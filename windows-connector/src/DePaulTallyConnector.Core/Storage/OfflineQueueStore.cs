using System.Text.Json;
using DePaulTallyConnector.Core.Models;
using DePaulTallyConnector.Core.Security;
using Microsoft.Data.Sqlite;

namespace DePaulTallyConnector.Core.Storage;

/// <summary>
/// Persistent SQLite offline synchronization queue with DPAPI-encrypted payload blobs at rest,
/// WAL durability, FIFO ordering, idempotency deduplication, exponential backoff, and checkpoints.
/// </summary>
public sealed class OfflineQueueStore : IDisposable
{
    private readonly string _connectionString;
    private readonly ISecretProtector _protector;
    private readonly SemaphoreSlim _gate = new(1, 1);

    public OfflineQueueStore(string databasePath, ISecretProtector? protector = null)
    {
        var dir = Path.GetDirectoryName(databasePath);
        if (!string.IsNullOrEmpty(dir)) Directory.CreateDirectory(dir);
        _connectionString = $"Data Source={databasePath};Mode=ReadWriteCreate;Cache=Shared;Default Timeout=10";
        _protector = protector ?? new DpapiSecretProtector();
        InitializeSchema();
    }

    private void InitializeSchema()
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            PRAGMA journal_mode = WAL;
            PRAGMA synchronous = FULL;
            PRAGMA busy_timeout = 10000;

            CREATE TABLE IF NOT EXISTS sync_queue (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                idempotency_key TEXT NOT NULL UNIQUE,
                payload_protected TEXT NOT NULL,
                attempts INTEGER NOT NULL DEFAULT 0,
                next_attempt_at TEXT NOT NULL,
                last_error TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_sync_queue_due
                ON sync_queue (next_attempt_at ASC, id ASC);

            CREATE TABLE IF NOT EXISTS sync_checkpoints (
                stream_name TEXT PRIMARY KEY,
                last_alter_id INTEGER NOT NULL DEFAULT 0,
                last_voucher_date TEXT NOT NULL DEFAULT '',
                updated_at TEXT NOT NULL
            );
            """;
        cmd.ExecuteNonQuery();
    }

    private SqliteConnection OpenConnection()
    {
        var conn = new SqliteConnection(_connectionString);
        conn.Open();
        return conn;
    }

    public async Task<bool> EnqueueAsync(string idempotencyKey, SyncBatchPayload payload, CancellationToken ct = default)
    {
        var json = JsonSerializer.Serialize(payload);
        var protectedBlob = _protector.Protect(json);
        var nowIso = DateTimeOffset.UtcNow.ToString("O");

        await _gate.WaitAsync(ct);
        try
        {
            await using var conn = OpenConnection();
            await using var cmd = conn.CreateCommand();
            cmd.CommandText = """
                INSERT OR IGNORE INTO sync_queue (idempotency_key, payload_protected, attempts, next_attempt_at, last_error, created_at)
                VALUES ($key, $payload, 0, $now, '', $now);
                """;
            cmd.Parameters.AddWithValue("$key", idempotencyKey);
            cmd.Parameters.AddWithValue("$payload", protectedBlob);
            cmd.Parameters.AddWithValue("$now", nowIso);
            return await cmd.ExecuteNonQueryAsync(ct) > 0;
        }
        finally
        {
            _gate.Release();
        }
    }

    public async Task<List<QueuedBatchItem>> GetDueItemsAsync(int limit = 10, CancellationToken ct = default)
    {
        var nowIso = DateTimeOffset.UtcNow.ToString("O");
        var list = new List<QueuedBatchItem>();

        await _gate.WaitAsync(ct);
        try
        {
            await using var conn = OpenConnection();
            await using var cmd = conn.CreateCommand();
            cmd.CommandText = """
                SELECT id, idempotency_key, payload_protected, attempts, next_attempt_at, last_error, created_at
                FROM sync_queue
                WHERE next_attempt_at <= $now
                ORDER BY id ASC
                LIMIT $limit;
                """;
            cmd.Parameters.AddWithValue("$now", nowIso);
            cmd.Parameters.AddWithValue("$limit", Math.Clamp(limit, 1, 50));

            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
            {
                var protectedPayload = reader.GetString(2);
                string decrypted;
                try
                {
                    decrypted = _protector.Unprotect(protectedPayload);
                }
                catch
                {
                    decrypted = "";
                }

                list.Add(new QueuedBatchItem
                {
                    Id = reader.GetInt64(0),
                    IdempotencyKey = reader.GetString(1),
                    PayloadJson = decrypted,
                    Attempts = reader.GetInt32(3),
                    NextAttemptAt = DateTimeOffset.Parse(reader.GetString(4)),
                    LastError = reader.GetString(5),
                    CreatedAt = DateTimeOffset.Parse(reader.GetString(6))
                });
            }
        }
        finally
        {
            _gate.Release();
        }
        return list;
    }

    public async Task MarkSucceededAsync(long id, CancellationToken ct = default)
    {
        await _gate.WaitAsync(ct);
        try
        {
            await using var conn = OpenConnection();
            await using var cmd = conn.CreateCommand();
            cmd.CommandText = "DELETE FROM sync_queue WHERE id = $id;";
            cmd.Parameters.AddWithValue("$id", id);
            await cmd.ExecuteNonQueryAsync(ct);
        }
        finally
        {
            _gate.Release();
        }
    }

    public async Task MarkFailedWithBackoffAsync(long id, int attempts, string error, CancellationToken ct = default)
    {
        var backoffSeconds = Math.Min(1800, (int)Math.Pow(2, Math.Clamp(attempts, 1, 10)) * 5);
        var nextAt = DateTimeOffset.UtcNow.AddSeconds(backoffSeconds).ToString("O");
        var safeErr = LogRedactor.Redact(error);
        if (safeErr.Length > 500) safeErr = safeErr[..500];

        await _gate.WaitAsync(ct);
        try
        {
            await using var conn = OpenConnection();
            await using var cmd = conn.CreateCommand();
            cmd.CommandText = """
                UPDATE sync_queue
                SET attempts = $attempts, next_attempt_at = $nextAt, last_error = $err
                WHERE id = $id;
                """;
            cmd.Parameters.AddWithValue("$id", id);
            cmd.Parameters.AddWithValue("$attempts", attempts);
            cmd.Parameters.AddWithValue("$nextAt", nextAt);
            cmd.Parameters.AddWithValue("$err", safeErr);
            await cmd.ExecuteNonQueryAsync(ct);
        }
        finally
        {
            _gate.Release();
        }
    }

    public async Task<(int Pending, int Failed)> GetCountsAsync(CancellationToken ct = default)
    {
        await _gate.WaitAsync(ct);
        try
        {
            await using var conn = OpenConnection();
            await using var cmd = conn.CreateCommand();
            cmd.CommandText = """
                SELECT
                    COUNT(*),
                    SUM(CASE WHEN attempts > 0 THEN 1 ELSE 0 END)
                FROM sync_queue;
                """;
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            if (await reader.ReadAsync(ct))
            {
                var pending = reader.IsDBNull(0) ? 0 : reader.GetInt32(0);
                var failed = reader.IsDBNull(1) ? 0 : reader.GetInt32(1);
                return (pending, failed);
            }
            return (0, 0);
        }
        finally
        {
            _gate.Release();
        }
    }

    public async Task<(long LastAlterId, string LastVoucherDate)> GetCheckpointAsync(string streamName, CancellationToken ct = default)
    {
        await _gate.WaitAsync(ct);
        try
        {
            await using var conn = OpenConnection();
            await using var cmd = conn.CreateCommand();
            cmd.CommandText = "SELECT last_alter_id, last_voucher_date FROM sync_checkpoints WHERE stream_name = $name;";
            cmd.Parameters.AddWithValue("$name", streamName);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            if (await reader.ReadAsync(ct))
            {
                return (reader.GetInt64(0), reader.GetString(1));
            }
            return (0, "");
        }
        finally
        {
            _gate.Release();
        }
    }

    public async Task SaveCheckpointAsync(string streamName, long alterId, string lastVoucherDate = "", CancellationToken ct = default)
    {
        await _gate.WaitAsync(ct);
        try
        {
            await using var conn = OpenConnection();
            await using var cmd = conn.CreateCommand();
            cmd.CommandText = """
                INSERT INTO sync_checkpoints (stream_name, last_alter_id, last_voucher_date, updated_at)
                VALUES ($name, $alterId, $vchDate, $now)
                ON CONFLICT(stream_name) DO UPDATE SET
                    last_alter_id = MAX(sync_checkpoints.last_alter_id, excluded.last_alter_id),
                    last_voucher_date = CASE WHEN excluded.last_voucher_date != '' THEN excluded.last_voucher_date ELSE sync_checkpoints.last_voucher_date END,
                    updated_at = excluded.updated_at;
                """;
            cmd.Parameters.AddWithValue("$name", streamName);
            cmd.Parameters.AddWithValue("$alterId", alterId);
            cmd.Parameters.AddWithValue("$vchDate", lastVoucherDate);
            cmd.Parameters.AddWithValue("$now", DateTimeOffset.UtcNow.ToString("O"));
            await cmd.ExecuteNonQueryAsync(ct);
        }
        finally
        {
            _gate.Release();
        }
    }

    public void Dispose()
    {
        SqliteConnection.ClearAllPools();
        _gate.Dispose();
    }
}
