import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import '../models/models.dart';

class ApiResponse<T> {
  final T data;
  final bool isLive;
  final String? warning;

  const ApiResponse({
    required this.data,
    required this.isLive,
    this.warning,
  });
}

class ApiException implements Exception {
  final String message;
  final int? statusCode;

  const ApiException(this.message, [this.statusCode]);

  @override
  String toString() => message;
}

class ApiService extends ChangeNotifier {
  static const String _prefBaseUrlKey = 'depaul_api_base_url';
  static const String _prefAdminCookieKey = 'depaul_admin_cookie';
  static const FlutterSecureStorage _secureStorage = FlutterSecureStorage(
    aOptions: AndroidOptions(encryptedSharedPreferences: true),
  );
  static const String _envBaseUrl = String.fromEnvironment('API_BASE_URL');
  static const String productionServerUrl =
      'https://frontend-taupe-mu-74.vercel.app';

  String _baseUrl = _defaultBaseUrl();
  String _adminCookie = '';
  bool _initialized = false;
  bool _isConnected = false;
  Map<String, String> _siteImages = {};

  String get baseUrl => _baseUrl;
  bool get isAdminLoggedIn => _adminCookie.isNotEmpty;
  bool get isInitialized => _initialized;
  bool get isConnected => _isConnected;
  Map<String, String> get siteImages => Map.unmodifiable(_siteImages);

  String siteImage(String slot) => _siteImages[slot] ?? '';

  static String _defaultBaseUrl() {
    if (_envBaseUrl.isNotEmpty) {
      return _normalizeUrl(_envBaseUrl);
    }
    return productionServerUrl;
  }

  static String _normalizeUrl(String url) {
    final trimmed = url.trim();
    if (trimmed.endsWith('/')) {
      return trimmed.substring(0, trimmed.length - 1);
    }
    return trimmed;
  }

  Future<void> init({bool autoDetect = true}) async {
    if (_initialized) return;
    final prefs = await SharedPreferences.getInstance();
    _baseUrl = _defaultBaseUrl();
    if (prefs.containsKey(_prefBaseUrlKey)) {
      await prefs.remove(_prefBaseUrlKey);
    }
    // Migrate any legacy plain-text session cookie into Android Keystore / iOS Keychain
    final legacyCookie = prefs.getString(_prefAdminCookieKey);
    if (legacyCookie != null && legacyCookie.isNotEmpty) {
      await _secureStorage.write(key: _prefAdminCookieKey, value: legacyCookie);
      await prefs.remove(_prefAdminCookieKey);
      _adminCookie = legacyCookie;
    } else {
      _adminCookie = await _secureStorage.read(key: _prefAdminCookieKey) ?? '';
    }
    _initialized = true;
    notifyListeners();
  }

  Future<bool> testConnection(String url, {int timeoutSeconds = 5}) async {
    try {
      final clean = _normalizeUrl(url);
      final response = await http
          .get(
            Uri.parse('$clean/api/notices'),
            headers: const {'Accept': 'application/json'},
          )
          .timeout(Duration(seconds: timeoutSeconds));
      if (response.statusCode == 200) {
        final decoded = jsonDecode(response.body);
        return decoded is Map<String, dynamic> && decoded['success'] == true;
      }
    } catch (_) {}
    return false;
  }

  String resolveUrl(String pathOrUrl) {
    final value = pathOrUrl.trim();
    if (value.isEmpty) return '';
    if (value.startsWith('http://') || value.startsWith('https://')) {
      return value;
    }
    if (value.startsWith('/')) {
      return '$_baseUrl$value';
    }
    return '$_baseUrl/$value';
  }

  Uri _uri(String path, [Map<String, String>? queryParameters]) {
    final full = '$_baseUrl$path';
    final parsed = Uri.parse(full);
    if (queryParameters == null || queryParameters.isEmpty) {
      return parsed;
    }
    return parsed.replace(queryParameters: queryParameters);
  }

  Map<String, String> _headers({bool includeAdmin = false}) {
    final map = <String, String>{
      'Accept': 'application/json',
      'Content-Type': 'application/json',
    };
    if (includeAdmin && _adminCookie.isNotEmpty) {
      map['Cookie'] = _adminCookie;
    }
    return map;
  }

  Future<http.Response> _get(String path,
      {Map<String, String>? query, bool admin = false}) {
    return http
        .get(_uri(path, query), headers: _headers(includeAdmin: admin))
        .timeout(const Duration(seconds: 15));
  }

  // ---------------- PUBLIC ENDPOINTS ----------------

  Future<ApiResponse<List<NoticeItem>>> fetchNotices() async {
    try {
      final response = await _get('/api/notices');
      final decoded = jsonDecode(response.body) as Map<String, dynamic>;
      if (response.statusCode == 200 && decoded['success'] == true) {
        final list = (decoded['notices'] as List<dynamic>? ?? [])
            .whereType<Map<String, dynamic>>()
            .map(NoticeItem.fromJson)
            .toList();
        if (!_isConnected) {
          _isConnected = true;
          notifyListeners();
        }
        return ApiResponse(data: list, isLive: true);
      }
      throw ApiException(decoded['message']?.toString() ?? 'Unable to load notices.');
    } catch (_) {
      if (_isConnected) {
        _isConnected = false;
        notifyListeners();
      }
      return const ApiResponse(
        data: [],
        isLive: false,
        warning: 'Unable to load notices from server. Tap Retry to refresh.',
      );
    }
  }

  Future<ApiResponse<List<SchoolEventItem>>> fetchEvents({int? limit}) async {
    try {
      final query = limit != null ? {'limit': '$limit'} : null;
      final response = await _get('/api/events', query: query);
      final decoded = jsonDecode(response.body) as Map<String, dynamic>;
      if (response.statusCode == 200 && decoded['success'] == true) {
        final list = (decoded['events'] as List<dynamic>? ?? [])
            .whereType<Map<String, dynamic>>()
            .map(SchoolEventItem.fromJson)
            .toList();
        return ApiResponse(data: list, isLive: true);
      }
      throw ApiException('Unable to load events.');
    } catch (_) {
      return const ApiResponse(
        data: [],
        isLive: false,
        warning: 'Unable to load events from server. Tap Retry to refresh.',
      );
    }
  }

  Future<ApiResponse<List<GalleryPhotoItem>>> fetchGallery() async {
    try {
      final response = await _get('/api/gallery');
      if (response.statusCode == 200) {
        final decoded = jsonDecode(response.body);
        if (decoded is List) {
          final items = decoded
              .whereType<Map<String, dynamic>>()
              .map(GalleryPhotoItem.fromJson)
              .toList();
          return ApiResponse(data: items, isLive: true);
        }
      }
      throw const ApiException('Unable to load gallery.');
    } catch (_) {
      return const ApiResponse(
        data: [],
        isLive: false,
        warning: 'Unable to load photo gallery from server. Tap Retry to refresh.',
      );
    }
  }

  Future<ApiResponse<List<StaffMember>>> fetchPublicStaff() async {
    try {
      final response = await _get('/api/staff/public');
      final decoded = jsonDecode(response.body) as Map<String, dynamic>;
      if (response.statusCode == 200 && decoded['success'] == true) {
        final list = (decoded['staff'] as List<dynamic>? ?? [])
            .whereType<Map<String, dynamic>>()
            .map(StaffMember.fromJson)
            .toList();
        return ApiResponse(data: list, isLive: true);
      }
      throw const ApiException('Unable to load staff directory.');
    } catch (_) {
      return const ApiResponse(
        data: [],
        isLive: false,
        warning: 'Unable to load teacher profiles from server.',
      );
    }
  }

  Future<ApiResponse<List<BookItem>>> fetchBookList() async {
    try {
      final response = await _get('/api/book-list');
      final decoded = jsonDecode(response.body) as Map<String, dynamic>;
      if (response.statusCode == 200 && decoded['success'] == true) {
        final list = (decoded['books'] as List<dynamic>? ?? [])
            .whereType<Map<String, dynamic>>()
            .map(BookItem.fromJson)
            .toList();
        return ApiResponse(data: list, isLive: true);
      }
      throw const ApiException('Unable to load book list.');
    } catch (_) {
      return const ApiResponse(
        data: [],
        isLive: false,
        warning: 'Unable to load book list from server. Tap Retry to refresh.',
      );
    }
  }

  Future<ApiResponse<List<DisclosureDocument>>> fetchDisclosures() async {
    try {
      final response = await _get('/api/mandatory-disclosure/public');
      final decoded = jsonDecode(response.body) as Map<String, dynamic>;
      if (response.statusCode == 200 && decoded['success'] == true) {
        final list = (decoded['data'] as List<dynamic>? ?? [])
            .whereType<Map<String, dynamic>>()
            .map(DisclosureDocument.fromJson)
            .toList();
        return ApiResponse(data: list, isLive: true);
      }
      throw const ApiException('Unable to load disclosures.');
    } catch (_) {
      return const ApiResponse(
        data: [],
        isLive: false,
        warning: 'Connect to server to download statutory disclosure PDFs.',
      );
    }
  }

  Future<List<BoardExamResult>> fetchBoardResults() async {
    try {
      final response = await _get('/api/mandatory-disclosure/content');
      final decoded = jsonDecode(response.body) as Map<String, dynamic>;
      if (response.statusCode == 200 && decoded['success'] == true) {
        final data = decoded['data'] as Map<String, dynamic>?;
        final ra = data?['resultsAndAcademics'] as Map<String, dynamic>?;
        final raw = ra?['boardResults'] as List<dynamic>? ?? [];
        return raw
            .whereType<Map<String, dynamic>>()
            .where((item) => item['published'] == true)
            .map(BoardExamResult.fromJson)
            .toList();
      }
    } catch (_) {}
    return [];
  }

  Future<Map<String, String>> fetchSiteImages() async {
    try {
      final response = await _get('/api/site-images');
      final decoded = jsonDecode(response.body) as Map<String, dynamic>;
      if (response.statusCode == 200 && decoded['success'] == true) {
        final raw = decoded['images'] as Map<String, dynamic>? ?? {};
        final resolved =
            raw.map((k, v) => MapEntry(k, resolveUrl(v.toString())));
        _siteImages = resolved;
        notifyListeners();
        return resolved;
      }
    } catch (_) {}
    return _siteImages;
  }

  // ---------------- EXAM RESULTS ----------------

  Future<List<ExaminationOption>> fetchExaminations({
    required String academicYear,
    required String className,
  }) async {
    final response = await _get(
      '/api/exam-results/examinations',
      query: {
        'academicYear': academicYear,
        'className': className,
      },
    );
    final decoded = jsonDecode(response.body) as Map<String, dynamic>;
    if (response.statusCode == 200 && decoded['success'] == true) {
      return (decoded['examinations'] as List<dynamic>? ?? [])
          .whereType<Map<String, dynamic>>()
          .map(ExaminationOption.fromJson)
          .toList();
    }
    throw ApiException(
      decoded['message']?.toString() ?? 'Unable to load examinations.',
      response.statusCode,
    );
  }

  Future<ExamResult> lookupExamResult({
    required String academicYear,
    required String className,
    required ExaminationOption examination,
    required String rollNumber,
  }) async {
    final params = <String, String>{
      'academicYear': academicYear,
      'className': className,
      'rollNumber': rollNumber.trim(),
    };
    if (examination.examinationKey.isNotEmpty) {
      params['examinationKey'] = examination.examinationKey;
    } else {
      params['examinationName'] = examination.examinationName;
    }

    final response = await _get('/api/exam-results/lookup', query: params);
    final decoded = jsonDecode(response.body) as Map<String, dynamic>;
    if (response.statusCode == 200 &&
        decoded['success'] == true &&
        decoded['result'] is Map<String, dynamic>) {
      return ExamResult.fromJson(decoded['result'] as Map<String, dynamic>);
    }
    throw ApiException(
      decoded['message']?.toString() ?? 'Unable to find your result.',
      response.statusCode,
    );
  }

  // ---------------- ENQUIRY SUBMISSION ----------------

  Future<void> submitEnquiry({
    required String name,
    required String phone,
    required String email,
    required String subject,
    required String message,
  }) async {
    final response = await http
        .post(
          _uri('/api/enquiries'),
          headers: _headers(),
          body: jsonEncode({
            'name': name.trim(),
            'phone': phone.trim(),
            'email': email.trim(),
            'subject': subject.trim(),
            'message': message.trim(),
          }),
        )
        .timeout(const Duration(seconds: 12));

    final decoded = jsonDecode(response.body) as Map<String, dynamic>;
    if (response.statusCode >= 200 &&
        response.statusCode < 300 &&
        decoded['success'] == true) {
      return;
    }
    throw ApiException(
      decoded['error']?.toString() ?? 'Unable to submit your enquiry.',
      response.statusCode,
    );
  }

  // ---------------- ADMIN PORTAL ----------------

  Future<void> adminLogin({
    required String email,
    required String password,
  }) async {
    final response = await http
        .post(
          _uri('/api/admin/login'),
          headers: _headers(),
          body: jsonEncode({
            'email': email.trim(),
            'password': password,
          }),
        )
        .timeout(const Duration(seconds: 12));

    final decoded = jsonDecode(response.body) as Map<String, dynamic>;
    if (response.statusCode != 200 || decoded['success'] != true) {
      throw ApiException(
        decoded['error']?.toString() ?? 'Invalid email or password.',
        response.statusCode,
      );
    }

    final setCookie = response.headers['set-cookie'] ?? '';
    final match = RegExp(r'depaul_admin_session=([^;]+)').firstMatch(setCookie);
    if (match == null) {
      throw const ApiException('Login succeeded but session cookie was not received.');
    }

    _adminCookie = 'depaul_admin_session=${match.group(1)}';
    await _secureStorage.write(key: _prefAdminCookieKey, value: _adminCookie);
    notifyListeners();
  }

  Future<void> adminLogout() async {
    _adminCookie = '';
    await _secureStorage.delete(key: _prefAdminCookieKey);
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_prefAdminCookieKey);
    notifyListeners();
  }

  Future<List<NoticeItem>> adminFetchNotices() async {
    final response = await _get('/api/admin/notices', admin: true);
    final decoded = jsonDecode(response.body) as Map<String, dynamic>;
    if (response.statusCode == 200 && decoded['success'] == true) {
      return (decoded['notices'] as List<dynamic>? ?? [])
          .whereType<Map<String, dynamic>>()
          .map(NoticeItem.fromJson)
          .toList();
    }
    throw ApiException(
      decoded['error']?.toString() ?? 'Unable to load admin notices.',
      response.statusCode,
    );
  }

  Future<void> adminCreateNotice({
    required String title,
    required String description,
    required String date,
    String pdfUrl = '',
    bool published = true,
    bool isLatest = false,
  }) async {
    final response = await http
        .post(
          _uri('/api/admin/notices'),
          headers: _headers(includeAdmin: true),
          body: jsonEncode({
            'title': title.trim(),
            'description': description.trim(),
            'date': date,
            'pdfUrl': pdfUrl.trim(),
            'published': published,
            'isLatest': isLatest,
          }),
        )
        .timeout(const Duration(seconds: 12));

    final decoded = jsonDecode(response.body) as Map<String, dynamic>;
    if (response.statusCode < 200 ||
        response.statusCode >= 300 ||
        decoded['success'] != true) {
      throw ApiException(
        decoded['error']?.toString() ?? 'Unable to save notice.',
        response.statusCode,
      );
    }
  }

  Future<void> adminDeleteNotice(String id) async {
    final response = await http
        .delete(
          _uri('/api/admin/notices', {'id': id}),
          headers: _headers(includeAdmin: true),
        )
        .timeout(const Duration(seconds: 10));
    final decoded = jsonDecode(response.body) as Map<String, dynamic>;
    if (response.statusCode != 200 || decoded['success'] != true) {
      throw ApiException(
        decoded['error']?.toString() ?? 'Unable to delete notice.',
        response.statusCode,
      );
    }
  }

  Future<List<EnquiryItem>> adminFetchEnquiries() async {
    final response = await _get('/api/admin/enquiries', admin: true);
    final decoded = jsonDecode(response.body) as Map<String, dynamic>;
    if (response.statusCode == 200 && decoded['success'] == true) {
      return (decoded['enquiries'] as List<dynamic>? ?? [])
          .whereType<Map<String, dynamic>>()
          .map(EnquiryItem.fromJson)
          .toList();
    }
    throw ApiException(
      decoded['error']?.toString() ?? 'Unable to load enquiries.',
      response.statusCode,
    );
  }

  Future<void> adminUpdateEnquiryStatus(String id, String status) async {
    final response = await http
        .patch(
          _uri('/api/admin/enquiries'),
          headers: _headers(includeAdmin: true),
          body: jsonEncode({'id': id, 'status': status}),
        )
        .timeout(const Duration(seconds: 10));

    final decoded = jsonDecode(response.body) as Map<String, dynamic>;
    if (response.statusCode != 200 || decoded['success'] != true) {
      throw ApiException(
        decoded['error']?.toString() ?? 'Unable to update enquiry.',
        response.statusCode,
      );
    }
  }

  Future<List<SchoolEventItem>> adminFetchEvents() async {
    final response = await _get('/api/admin/events', admin: true);
    final decoded = jsonDecode(response.body) as Map<String, dynamic>;
    if (response.statusCode == 200 && decoded['success'] == true) {
      return (decoded['events'] as List<dynamic>? ?? [])
          .whereType<Map<String, dynamic>>()
          .map(SchoolEventItem.fromJson)
          .toList();
    }
    throw ApiException(
      decoded['error']?.toString() ?? 'Unable to load admin events.',
      response.statusCode,
    );
  }

  Future<void> adminCreateEvent({
    required String title,
    required String description,
    required String eventDate,
    required String venue,
    required String status,
    bool published = true,
  }) async {
    final response = await http
        .post(
          _uri('/api/admin/events'),
          headers: _headers(includeAdmin: true),
          body: jsonEncode({
            'title': title.trim(),
            'description': description.trim(),
            'eventDate': eventDate,
            'venue': venue.trim(),
            'status': status,
            'published': published,
            'imageUrl': '',
          }),
        )
        .timeout(const Duration(seconds: 12));

    final decoded = jsonDecode(response.body) as Map<String, dynamic>;
    if (response.statusCode < 200 ||
        response.statusCode >= 300 ||
        decoded['success'] != true) {
      throw ApiException(
        decoded['error']?.toString() ?? 'Unable to create event.',
        response.statusCode,
      );
    }
  }
}
