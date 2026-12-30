using Microsoft.Data.Sqlite;
using SchoolTallyConnector.Core.Security;

namespace SchoolTallyConnector.Core.Storage;

public sealed record QueuedSyncItem(long Id, string IdempotencyKey, string PayloadJson, int RetryCount);

/// <summary>
/// Durable SQLite offline queue with DPAPI-encrypted payloads so accounting records are never lost when offline.
/// </summary>
public sealed class OfflineQueueStore
{
    private readonly string _connectionString;

    public OfflineQueueStore(string? dbPath = null)
    {
        var path = dbPath ?? SecretStore.QueueDbPath;
        var dir = Path.GetDirectoryName(path);
        if (!string.IsNullOrEmpty(dir)) Directory.CreateDirectory(dir);
        _connectionString = $"Data Source={path};Default Timeout=5;Pooling=True";
        Initialize();
    }

    private void Initialize()
    {
        using var conn = new SqliteConnection(_connectionString);
        conn.Open();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            pragma journal_mode=WAL;
            pragma busy_timeout=5000;
            create table if not exists sync_queue (
              id integer primary key autoincrement,
              idempotency_key text not null unique,
              encrypted_payload text not null,
              retry_count integer not null default 0,
              created_at text not null
            );
            create table if not exists checkpoints (
              stream_name text primary key,
              last_alter_id integer not null default 0,
              updated_at text not null
            );
            """;
        cmd.ExecuteNonQuery();
    }

    public void Enqueue(string idempotencyKey, string payloadJson)
    {
        using var conn = new SqliteConnection(_connectionString);
        conn.Open();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            insert or ignore into sync_queue (idempotency_key, encrypted_payload, created_at)
            values ($key, $payload, $at)
            """;
        cmd.Parameters.AddWithValue("$key", idempotencyKey);
        cmd.Parameters.AddWithValue("$payload", SecretStore.ProtectString(payloadJson));
        cmd.Parameters.AddWithValue("$at", DateTimeOffset.UtcNow.ToString("O"));
        cmd.ExecuteNonQuery();
    }

    public List<QueuedSyncItem> PeekBatch(int limit = 10)
    {
        var list = new List<QueuedSyncItem>();
        using var conn = new SqliteConnection(_connectionString);
        conn.Open();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = "select id, idempotency_key, encrypted_payload, retry_count from sync_queue order by id asc limit $limit";
        cmd.Parameters.AddWithValue("$limit", limit);
        using var reader = cmd.ExecuteReader();
        while (reader.Read())
        {
            list.Add(new QueuedSyncItem(
                reader.GetInt64(0),
                reader.GetString(1),
                SecretStore.UnprotectString(reader.GetString(2)),
                reader.GetInt32(3)));
        }
        return list;
    }

    public void MarkCompleted(long id)
    {
        using var conn = new SqliteConnection(_connectionString);
        conn.Open();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = "delete from sync_queue where id = $id";
        cmd.Parameters.AddWithValue("$id", id);
        cmd.ExecuteNonQuery();
    }

    public void IncrementRetry(long id)
    {
        using var conn = new SqliteConnection(_connectionString);
        conn.Open();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = "update sync_queue set retry_count = retry_count + 1 where id = $id";
        cmd.Parameters.AddWithValue("$id", id);
        cmd.ExecuteNonQuery();
    }

    public int GetPendingCount()
    {
        using var conn = new SqliteConnection(_connectionString);
        conn.Open();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = "select count(*) from sync_queue";
        return Convert.ToInt32(cmd.ExecuteScalar());
    }

    public long GetCheckpoint(string streamName)
    {
        using var conn = new SqliteConnection(_connectionString);
        conn.Open();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = "select last_alter_id from checkpoints where stream_name = $s";
        cmd.Parameters.AddWithValue("$s", streamName);
        var val = cmd.ExecuteScalar();
        return val is null ? 0 : Convert.ToInt64(val);
    }

    public void SetCheckpoint(string streamName, long alterId)
    {
        using var conn = new SqliteConnection(_connectionString);
        conn.Open();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            insert into checkpoints (stream_name, last_alter_id, updated_at)
            values ($s, $a, $at)
            on conflict(stream_name) do update set last_alter_id = max(checkpoints.last_alter_id, excluded.last_alter_id), updated_at = excluded.updated_at
            """;
        cmd.Parameters.AddWithValue("$s", streamName);
        cmd.Parameters.AddWithValue("$a", alterId);
        cmd.Parameters.AddWithValue("$at", DateTimeOffset.UtcNow.ToString("O"));
        cmd.ExecuteNonQuery();
    }
}
