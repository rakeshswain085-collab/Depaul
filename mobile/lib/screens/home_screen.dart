import 'package:flutter/material.dart';

import '../config/school_data.dart';
import '../models/models.dart';
import '../services/api_service.dart';
import '../theme/app_theme.dart';
import '../widgets/common_widgets.dart';
import 'secondary_screens.dart';

class HomeScreen extends StatefulWidget {
  final ApiService api;
  final void Function(int tabIndex) onSelectTab;

  const HomeScreen({
    super.key,
    required this.api,
    required this.onSelectTab,
  });

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  List<NoticeItem> _notices = [];
  List<SchoolEventItem> _events = [];
  List<StaffMember> _staff = [];
  List<GalleryPhotoItem> _gallery = [];
  Map<String, String> _siteImages = {};
  String _selectedTeacherCategory = 'PGT Teachers';
  bool _loading = true;
  bool _isLive = true;
  late String _lastBaseUrl;

  @override
  void initState() {
    super.initState();
    _lastBaseUrl = widget.api.baseUrl;
    widget.api.addListener(_onApiChanged);
    _loadData();
  }

  @override
  void dispose() {
    widget.api.removeListener(_onApiChanged);
    super.dispose();
  }

  void _onApiChanged() {
    if (widget.api.baseUrl != _lastBaseUrl) {
      _lastBaseUrl = widget.api.baseUrl;
      _loadData();
    }
  }

  Future<void> _loadData() async {
    final results = await Future.wait([
      widget.api.fetchNotices(),
      widget.api.fetchEvents(limit: 4),
      widget.api.fetchSiteImages(),
      widget.api.fetchPublicStaff(),
      widget.api.fetchGallery(),
    ]);
    if (!mounted) return;
    final noticesRes = results[0] as ApiResponse<List<NoticeItem>>;
    final eventsRes = results[1] as ApiResponse<List<SchoolEventItem>>;
    final siteImages = results[2] as Map<String, String>;
    final staffRes = results[3] as ApiResponse<List<StaffMember>>;
    final galleryRes = results[4] as ApiResponse<List<GalleryPhotoItem>>;

    setState(() {
      _notices = noticesRes.data;
      _events = eventsRes.data;
      _siteImages = siteImages;
      _staff = staffRes.data;
      _gallery = galleryRes.data;
      _loading = false;
      _isLive = noticesRes.isLive && eventsRes.isLive;
    });
  }

  void _push(Widget screen) {
    Navigator.push(context, MaterialPageRoute(builder: (_) => screen));
  }

  String _normalizeTeacherCategory(String raw) {
    if (raw == 'PGT' || raw == 'PGT Teachers') return 'PGT Teachers';
    if (raw == 'TGT' || raw == 'TGT Teachers') return 'TGT Teachers';
    if (raw == 'PRT' || raw == 'PRT Teachers') return 'PRT Teachers';
    return raw;
  }

  @override
  Widget build(BuildContext context) {
    final latestNotice = _notices.isNotEmpty ? _notices.first : null;

    return RefreshIndicator(
      onRefresh: _loadData,
      child: ListView(
        padding: EdgeInsets.zero,
        children: [
          _buildHero(),
          if (_loading && _notices.isEmpty && _events.isEmpty)
            const Padding(
              padding: EdgeInsets.fromLTRB(16, 22, 16, 6),
              child: Center(
                child: SizedBox(
                  width: 24,
                  height: 24,
                  child: CircularProgressIndicator(strokeWidth: 2.5),
                ),
              ),
            )
          else if (!_isLive)
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 14, 16, 0),
              child: StatusBanner(
                message:
                    'Unable to reach school server. Check internet and tap Retry.',
                onConfigure: _loadData,
              ),
            ),
          if (latestNotice != null) _buildLatestNoticeBanner(latestNotice),
          _buildAboutSection(),
          _buildLeadershipSection(),
          if (_staff.isNotEmpty) _buildTeachersSection(),
          if (_events.isNotEmpty) _buildEventsPreview(),
          if (_gallery.isNotEmpty) _buildGalleryPreview(),
          _buildQuickExploreGrid(),
          _buildSocialSection(),
          _buildFooterCard(),
        ],
      ),
    );
  }

  Widget _buildHero() {
    final heroUrl = _siteImages['homeHero'] ?? '';

    return Container(
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          colors: [AppColors.navy950, AppColors.navy900, AppColors.navy800],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
        borderRadius: BorderRadius.vertical(bottom: Radius.circular(32)),
      ),
      clipBehavior: Clip.antiAlias,
      child: Stack(
        children: [
          if (heroUrl.isNotEmpty)
            Positioned.fill(
              child: Opacity(
                opacity: 0.25,
                child: SchoolNetworkImage(
                  imageUrl: heroUrl,
                  fit: BoxFit.cover,
                  fallback: const SizedBox.shrink(),
                ),
              ),
            ),
          Positioned.fill(
            child: DecoratedBox(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  colors: [
                    AppColors.navy950.withValues(alpha: 0.88),
                    AppColors.navy900.withValues(alpha: 0.74),
                    AppColors.navy800.withValues(alpha: 0.94),
                  ],
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                ),
              ),
            ),
          ),
          const Positioned.fill(
            child: CustomPaint(painter: CrestAuraPainter()),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 22, 20, 26),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                  decoration: BoxDecoration(
                    color: AppColors.gold400.withValues(alpha: 0.16),
                    borderRadius: BorderRadius.circular(30),
                    border: Border.all(
                      color: AppColors.gold400.withValues(alpha: 0.48),
                    ),
                  ),
                  child: const Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        Icons.verified_rounded,
                        size: 13.5,
                        color: AppColors.gold300,
                      ),
                      SizedBox(width: 6),
                      Text(
                        'CBSE AFFILIATED · EST. ${SchoolConstants.established}',
                        style: TextStyle(
                          fontSize: 10.5,
                          fontWeight: FontWeight.w800,
                          letterSpacing: 1.4,
                          color: AppColors.gold300,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 16),
                const Text(
                  'WELCOME TO\nDE-PAUL SCHOOL, ASIKA',
                  style: TextStyle(
                    fontSize: 27,
                    fontWeight: FontWeight.w900,
                    height: 1.12,
                    letterSpacing: -0.35,
                    color: Colors.white,
                  ),
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Container(
                      width: 24,
                      height: 3,
                      decoration: BoxDecoration(
                        color: AppColors.gold400,
                        borderRadius: BorderRadius.circular(3),
                      ),
                    ),
                    const SizedBox(width: 8),
                    const Expanded(
                      child: Text(
                        SchoolConstants.tagline,
                        style: TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w700,
                          color: AppColors.gold300,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                const Text(
                  'Official campus hub for student exam results, live notices, school calendar, photo gallery, faculty directory and admissions.',
                  style: TextStyle(
                    fontSize: 13.5,
                    height: 1.52,
                    color: AppColors.navy100,
                  ),
                ),
                const SizedBox(height: 18),
                _buildAffiliationIdentityCard(),
                const SizedBox(height: 18),
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 14,
                    vertical: 13,
                  ),
                  decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: 0.08),
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(
                      color: Colors.white.withValues(alpha: 0.14),
                    ),
                  ),
                  child: IntrinsicHeight(
                    child: Row(
                      children: [
                        const Expanded(
                          child: _HeroStat('26+', 'Years of Excellence'),
                        ),
                        VerticalDivider(
                          width: 18,
                          thickness: 1,
                          color: Colors.white.withValues(alpha: 0.16),
                        ),
                        const Expanded(
                          child: _HeroStat('600+', 'Students'),
                        ),
                        VerticalDivider(
                          width: 18,
                          thickness: 1,
                          color: Colors.white.withValues(alpha: 0.16),
                        ),
                        const Expanded(
                          child: _HeroStat('Pre-Nur–XII', 'Classes Offered'),
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildLatestNoticeBanner(NoticeItem notice) {
    return Container(
      margin: const EdgeInsets.fromLTRB(16, 16, 16, 0),
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: AppColors.gold300, width: 1.4),
        boxShadow: AppShadows.goldAccent,
      ),
      child: InkWell(
        onTap: () => showNoticeDetailSheet(
          context,
          notice: notice,
          api: widget.api,
        ),
        child: IntrinsicHeight(
          child: Row(
            children: [
              Container(
                width: 6,
                decoration: const BoxDecoration(
                  gradient: LinearGradient(
                    colors: [AppColors.gold400, AppColors.gold500],
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                  ),
                ),
              ),
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.all(14),
                  child: Row(
                    children: [
                      Container(
                        width: 46,
                        height: 46,
                        decoration: BoxDecoration(
                          gradient: const LinearGradient(
                            colors: [AppColors.gold100, AppColors.gold50],
                            begin: Alignment.topLeft,
                            end: Alignment.bottomRight,
                          ),
                          borderRadius: BorderRadius.circular(14),
                        ),
                        child: const Icon(
                          Icons.campaign_rounded,
                          color: AppColors.navy900,
                          size: 23,
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                Container(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 8,
                                    vertical: 2.5,
                                  ),
                                  decoration: BoxDecoration(
                                    color: AppColors.gold100,
                                    borderRadius: BorderRadius.circular(8),
                                  ),
                                  child: Text(
                                    notice.isLatest
                                        ? 'LATEST NOTICE'
                                        : 'SCHOOL NOTICE',
                                    style: const TextStyle(
                                      fontSize: 9.5,
                                      fontWeight: FontWeight.w900,
                                      letterSpacing: 1.0,
                                      color: AppColors.gold700,
                                    ),
                                  ),
                                ),
                                const SizedBox(width: 8),
                                Text(
                                  formatSchoolDate(notice.date),
                                  style: const TextStyle(
                                    fontSize: 11,
                                    fontWeight: FontWeight.w600,
                                    color: AppColors.textMuted,
                                  ),
                                ),
                              ],
                            ),
                            const SizedBox(height: 5),
                            Text(
                              notice.title,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 14.5,
                                fontWeight: FontWeight.w800,
                                color: AppColors.navy900,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              notice.description,
                              maxLines: 2,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 12.5,
                                height: 1.35,
                                color: AppColors.textSecondary,
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(width: 8),
                      Container(
                        width: 28,
                        height: 28,
                        decoration: BoxDecoration(
                          color: AppColors.navy50,
                          borderRadius: BorderRadius.circular(9),
                        ),
                        child: const Icon(
                          Icons.arrow_forward_ios_rounded,
                          size: 13,
                          color: AppColors.navy700,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildAffiliationIdentityCard() {
    return Container(
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.96),
        borderRadius: BorderRadius.circular(22),
        border: Border.all(
          color: AppColors.gold300.withValues(alpha: 0.65),
          width: 1.2,
        ),
        boxShadow: AppShadows.elevated,
      ),
      child: Stack(
        children: [
          Positioned(
            right: 0,
            top: 0,
            child: CustomPaint(
              size: const Size(84, 58),
              painter: _DiagonalGoldSlashPainter(
                color: AppColors.gold100.withValues(alpha: 0.8),
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              children: [
                Row(
                  children: [
                    const SchoolCrest(size: 74, showBorder: true),
                    const SizedBox(width: 16),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 9,
                                  vertical: 4,
                                ),
                                decoration: BoxDecoration(
                                  color: AppColors.navy900,
                                  borderRadius: BorderRadius.circular(7),
                                ),
                                child: const Text(
                                  'CBSE',
                                  style: TextStyle(
                                    fontSize: 11.5,
                                    fontWeight: FontWeight.w900,
                                    color: Colors.white,
                                  ),
                                ),
                              ),
                              const SizedBox(width: 8),
                              const Expanded(
                                child: Text(
                                  'AFFILIATED SCHOOL',
                                  style: TextStyle(
                                    fontSize: 11,
                                    fontWeight: FontWeight.w800,
                                    letterSpacing: 0.6,
                                    color: AppColors.navy800,
                                  ),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 10),
                          const Text(
                            SchoolConstants.affiliation,
                            style: TextStyle(
                              fontSize: 28,
                              fontWeight: FontWeight.w900,
                              height: 1,
                              letterSpacing: -0.5,
                              color: AppColors.navy900,
                            ),
                          ),
                          const SizedBox(height: 4),
                          const Text(
                            'AFFILIATION NUMBER',
                            style: TextStyle(
                              fontSize: 10,
                              fontWeight: FontWeight.w700,
                              letterSpacing: 1.5,
                              color: AppColors.textMuted,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
                const Divider(height: 24, color: AppColors.borderSoft),
                Row(
                  children: [
                    const Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'DE-PAUL SCHOOL',
                            style: TextStyle(
                              fontSize: 15.5,
                              fontWeight: FontWeight.w900,
                              color: AppColors.navy900,
                            ),
                          ),
                          Text(
                            'Asika, Ganjam, Odisha',
                            style: TextStyle(
                              fontSize: 12.5,
                              color: AppColors.textMuted,
                            ),
                          ),
                        ],
                      ),
                    ),
                    ElevatedButton.icon(
                      onPressed: () => _push(const AffiliationScreen()),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppColors.navy900,
                        minimumSize: const Size(0, 42),
                        padding: const EdgeInsets.symmetric(horizontal: 15),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(12),
                        ),
                      ),
                      icon: const Icon(Icons.arrow_forward_rounded, size: 16),
                      label: const Text('Affiliation'),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildAboutSection() {
    final campusUrl = _siteImages['homeCampus'] ?? '';

    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 26, 16, 0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SectionHeader(
            eyebrow: 'About the School',
            title: 'Welcome to our school',
            description:
                'De-Paul Senior Secondary School, Asika — a welcoming educational environment where students learn, participate, develop confidence and grow with values.',
            trailing: TextButton(
              onPressed: () => _push(const AboutScreen()),
              child: const Text('More →'),
            ),
          ),
          const SizedBox(height: 14),
          GridView.count(
            crossAxisCount: 2,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            mainAxisSpacing: 10,
            crossAxisSpacing: 10,
            childAspectRatio: 1.72,
            children: const [
              _MiniFactCard(
                Icons.location_on_rounded,
                'Location',
                'Asika, Ganjam, Odisha',
              ),
              _MiniFactCard(
                Icons.school_rounded,
                'Board',
                'CBSE, New Delhi',
              ),
              _MiniFactCard(
                Icons.verified_rounded,
                'Affiliation No.',
                SchoolConstants.affiliation,
              ),
              _MiniFactCard(
                Icons.account_balance_rounded,
                'Classes',
                'Pre-Nursery – Class XII',
              ),
            ],
          ),
          if (campusUrl.isNotEmpty) ...[
            const SizedBox(height: 14),
            Stack(
              clipBehavior: Clip.none,
              children: [
                Container(
                  height: 196,
                  width: double.infinity,
                  clipBehavior: Clip.antiAlias,
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(22),
                    boxShadow: AppShadows.elevated,
                  ),
                  child: Stack(
                    fit: StackFit.expand,
                    children: [
                      SchoolNetworkImage(
                        imageUrl: campusUrl,
                        fit: BoxFit.cover,
                      ),
                      Positioned.fill(
                        child: DecoratedBox(
                          decoration: BoxDecoration(
                            gradient: LinearGradient(
                              colors: [
                                Colors.transparent,
                                AppColors.navy950.withValues(alpha: 0.45),
                              ],
                              begin: Alignment.topCenter,
                              end: Alignment.bottomCenter,
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                Positioned(
                  left: 14,
                  bottom: 14,
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 14,
                      vertical: 8,
                    ),
                    decoration: BoxDecoration(
                      gradient: const LinearGradient(
                        colors: [AppColors.gold400, AppColors.gold300],
                      ),
                      borderRadius: BorderRadius.circular(14),
                      boxShadow: AppShadows.card,
                    ),
                    child: const Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'ESTABLISHED',
                          style: TextStyle(
                            fontSize: 9,
                            fontWeight: FontWeight.w800,
                            letterSpacing: 1.2,
                            color: AppColors.navy950,
                          ),
                        ),
                        Text(
                          SchoolConstants.established,
                          style: TextStyle(
                            fontSize: 18,
                            fontWeight: FontWeight.w900,
                            height: 1.1,
                            color: AppColors.navy950,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildLeadershipSection() {
    final chairmanPhoto = _siteImages['chairman'] ?? '';
    final principalPhoto = _siteImages['principal'] ?? '';

    return Container(
      margin: const EdgeInsets.only(top: 28),
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          colors: [AppColors.navy50, AppColors.background],
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
        ),
      ),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const SectionHeader(
            eyebrow: 'Leadership',
            title: 'Messages from Our Leaders',
          ),
          const SizedBox(height: 16),
          ...SchoolConstants.leadershipMessages.map((msg) {
            final isChairman = msg['role'] == 'Chairman';
            final photoUrl = isChairman ? chairmanPhoto : principalPhoto;

            return Container(
              margin: const EdgeInsets.only(bottom: 16),
              clipBehavior: Clip.antiAlias,
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(22),
                border: Border.all(color: AppColors.navy100),
                boxShadow: AppShadows.card,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    width: double.infinity,
                    decoration: const BoxDecoration(
                      gradient: LinearGradient(
                        colors: [AppColors.navy950, AppColors.navy800],
                        begin: Alignment.centerLeft,
                        end: Alignment.centerRight,
                      ),
                    ),
                    child: Stack(
                      children: [
                        Positioned(
                          right: 0,
                          top: 0,
                          bottom: 0,
                          child: CustomPaint(
                            size: const Size(110, 92),
                            painter: _DiagonalGoldSlashPainter(
                              color: AppColors.gold400,
                            ),
                          ),
                        ),
                        Padding(
                          padding: const EdgeInsets.fromLTRB(16, 14, 16, 14),
                          child: Row(
                            children: [
                              Container(
                                width: 64,
                                height: 64,
                                padding: const EdgeInsets.all(2.5),
                                decoration: BoxDecoration(
                                  shape: BoxShape.circle,
                                  color: Colors.white,
                                  border: Border.all(
                                    color: AppColors.gold400,
                                    width: 2.2,
                                  ),
                                ),
                                child: ClipOval(
                                  child: photoUrl.isNotEmpty
                                      ? SchoolNetworkImage(
                                          imageUrl: photoUrl,
                                          fit: BoxFit.cover,
                                          alignment: Alignment.topCenter,
                                          fallback: _LeaderInitials(
                                            role: msg['role']!,
                                          ),
                                        )
                                      : _LeaderInitials(role: msg['role']!),
                                ),
                              ),
                              const SizedBox(width: 14),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      msg['name']!,
                                      style: const TextStyle(
                                        fontSize: 16.5,
                                        fontWeight: FontWeight.w800,
                                        color: Colors.white,
                                      ),
                                    ),
                                    const SizedBox(height: 4),
                                    Container(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 9,
                                        vertical: 2.5,
                                      ),
                                      decoration: BoxDecoration(
                                        color: AppColors.gold400
                                            .withValues(alpha: 0.2),
                                        borderRadius: BorderRadius.circular(8),
                                      ),
                                      child: Text(
                                        msg['role']!.toUpperCase(),
                                        style: const TextStyle(
                                          fontSize: 10,
                                          fontWeight: FontWeight.w800,
                                          letterSpacing: 1.0,
                                          color: AppColors.gold300,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Expanded(
                              child: Text(
                                msg['heading']!,
                                style: const TextStyle(
                                  fontSize: 15,
                                  fontWeight: FontWeight.w800,
                                  color: AppColors.navy900,
                                ),
                              ),
                            ),
                            const Icon(
                              Icons.format_quote_rounded,
                              color: AppColors.gold300,
                              size: 24,
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Container(
                          padding: const EdgeInsets.only(left: 12),
                          decoration: const BoxDecoration(
                            border: Border(
                              left: BorderSide(
                                color: AppColors.gold400,
                                width: 3.5,
                              ),
                            ),
                          ),
                          child: Text(
                            msg['body']!,
                            style: const TextStyle(
                              fontSize: 13.5,
                              height: 1.55,
                              color: AppColors.textSecondary,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            );
          }),
        ],
      ),
    );
  }

  Widget _buildTeachersSection() {
    const categories = ['PGT Teachers', 'TGT Teachers', 'PRT Teachers'];
    final teachers = _staff
        .where(
          (s) =>
              _normalizeTeacherCategory(s.category) == _selectedTeacherCategory,
        )
        .toList();

    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 20, 16, 0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SectionHeader(
            eyebrow: 'Our Faculty',
            title: 'Meet Our Teachers',
            trailing: TextButton(
              onPressed: () =>
                  _push(MandatoryDisclosureScreen(api: widget.api)),
              child: const Text('All Staff →'),
            ),
          ),
          const SizedBox(height: 12),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: categories.map((cat) {
                final selected = cat == _selectedTeacherCategory;
                return Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: ChoiceChip(
                    label: Text(cat),
                    selected: selected,
                    selectedColor: AppColors.navy900,
                    backgroundColor: Colors.white,
                    side: BorderSide(
                      color: selected ? AppColors.navy900 : AppColors.border,
                    ),
                    labelStyle: TextStyle(
                      color: selected ? Colors.white : AppColors.navy800,
                      fontWeight: FontWeight.w700,
                      fontSize: 12,
                    ),
                    onSelected: (_) =>
                        setState(() => _selectedTeacherCategory = cat),
                  ),
                );
              }).toList(),
            ),
          ),
          const SizedBox(height: 14),
          if (teachers.isEmpty)
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(18),
                border: Border.all(color: AppColors.border),
              ),
              child: Text(
                'No profiles published in $_selectedTeacherCategory yet.',
                style: const TextStyle(
                  fontSize: 13,
                  color: AppColors.textMuted,
                ),
              ),
            )
          else
            SizedBox(
              height: 202,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                itemCount: teachers.length,
                separatorBuilder: (_, _) => const SizedBox(width: 12),
                itemBuilder: (_, index) {
                  final person = teachers[index];
                  final photoUrl = widget.api.resolveUrl(person.photoUrl);
                  return Container(
                    width: 156,
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(20),
                      border: Border.all(color: AppColors.border),
                      boxShadow: AppShadows.card,
                    ),
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        CustomPaint(
                          painter: const DashedRingPainter(
                            color: AppColors.gold400,
                            strokeWidth: 2.2,
                          ),
                          child: Padding(
                            padding: const EdgeInsets.all(5),
                            child: ClipOval(
                              child: SizedBox(
                                width: 68,
                                height: 68,
                                child: photoUrl.isNotEmpty
                                    ? SchoolNetworkImage(
                                        imageUrl: photoUrl,
                                        fit: BoxFit.cover,
                                        alignment: Alignment.topCenter,
                                        fallback: _TeacherInitials(
                                            name: person.name),
                                      )
                                    : _TeacherInitials(name: person.name),
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(height: 10),
                        Text(
                          person.name,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          textAlign: TextAlign.center,
                          style: const TextStyle(
                            fontSize: 13.5,
                            fontWeight: FontWeight.w800,
                            color: AppColors.navy900,
                          ),
                        ),
                        const SizedBox(height: 3),
                        Text(
                          person.designation,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          textAlign: TextAlign.center,
                          style: const TextStyle(
                            fontSize: 11.5,
                            fontWeight: FontWeight.w600,
                            color: AppColors.textSecondary,
                          ),
                        ),
                        if (person.subject.isNotEmpty) ...[
                          const SizedBox(height: 7),
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 9,
                              vertical: 3,
                            ),
                            decoration: BoxDecoration(
                              color: AppColors.gold50,
                              borderRadius: BorderRadius.circular(10),
                              border: Border.all(color: AppColors.gold200),
                            ),
                            child: Text(
                              person.subject,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 10.5,
                                fontWeight: FontWeight.w700,
                                color: AppColors.gold700,
                              ),
                            ),
                          ),
                        ],
                      ],
                    ),
                  );
                },
              ),
            ),
        ],
      ),
    );
  }

  Widget _buildEventsPreview() {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 26, 16, 0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SectionHeader(
            eyebrow: 'School Calendar',
            title: 'Upcoming & Recent Events',
            trailing: TextButton(
              onPressed: () => widget.onSelectTab(1),
              child: const Text('View All →'),
            ),
          ),
          const SizedBox(height: 12),
          ..._events.take(3).map(
            (ev) {
              final isUpcoming = ev.status.toLowerCase() == 'upcoming';
              final dateParts = formatSchoolDate(ev.eventDate).split(' ');
              return Container(
                margin: const EdgeInsets.only(bottom: 10),
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(18),
                  border: Border.all(color: AppColors.border),
                  boxShadow: AppShadows.card,
                ),
                child: Row(
                  children: [
                    Container(
                      width: 58,
                      padding: const EdgeInsets.symmetric(vertical: 10),
                      decoration: BoxDecoration(
                        gradient: const LinearGradient(
                          colors: [AppColors.navy950, AppColors.navy800],
                          begin: Alignment.topCenter,
                          end: Alignment.bottomCenter,
                        ),
                        borderRadius: BorderRadius.circular(14),
                      ),
                      child: Column(
                        children: [
                          Text(
                            dateParts.first,
                            style: const TextStyle(
                              fontSize: 17.5,
                              fontWeight: FontWeight.w900,
                              color: AppColors.gold300,
                            ),
                          ),
                          Text(
                            dateParts.length > 1 ? dateParts[1] : '',
                            style: const TextStyle(
                              fontSize: 10.5,
                              fontWeight: FontWeight.w700,
                              color: Colors.white,
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            ev.title,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 15,
                              fontWeight: FontWeight.w800,
                              color: AppColors.navy900,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Row(
                            children: [
                              const Icon(
                                Icons.location_on_outlined,
                                size: 13.5,
                                color: AppColors.textMuted,
                              ),
                              const SizedBox(width: 4),
                              Expanded(
                                child: Text(
                                  ev.venue,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                    fontSize: 12,
                                    color: AppColors.textSecondary,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 8),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 4.5,
                      ),
                      decoration: BoxDecoration(
                        color:
                            isUpcoming ? AppColors.gold100 : AppColors.navy50,
                        borderRadius: BorderRadius.circular(20),
                      ),
                      child: Text(
                        ev.status,
                        style: TextStyle(
                          fontSize: 10.5,
                          fontWeight: FontWeight.w800,
                          color: isUpcoming
                              ? AppColors.gold700
                              : AppColors.navy700,
                        ),
                      ),
                    ),
                  ],
                ),
              );
            },
          ),
        ],
      ),
    );
  }

  Widget _buildGalleryPreview() {
    final previewPhotos = _gallery.take(8).toList();
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 24, 16, 0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SectionHeader(
            eyebrow: 'Memories',
            title: 'Campus Photo Gallery',
            trailing: TextButton(
              onPressed: () => _push(GalleryScreen(api: widget.api)),
              child: const Text('Full Gallery →'),
            ),
          ),
          const SizedBox(height: 12),
          SizedBox(
            height: 164,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: previewPhotos.length,
              separatorBuilder: (_, _) => const SizedBox(width: 12),
              itemBuilder: (_, index) {
                final photo = previewPhotos[index];
                final url = widget.api.resolveUrl(photo.imageUrl);
                return GestureDetector(
                  onTap: () => showGalleryLightbox(
                    context,
                    photo: photo,
                    imageUrl: url,
                  ),
                  child: Container(
                    width: 204,
                    clipBehavior: Clip.antiAlias,
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(20),
                      border: Border.all(color: AppColors.border),
                      boxShadow: AppShadows.card,
                    ),
                    child: Stack(
                      fit: StackFit.expand,
                      children: [
                        SchoolNetworkImage(imageUrl: url, fit: BoxFit.cover),
                        Positioned(
                          left: 10,
                          top: 10,
                          child: Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 8,
                              vertical: 3,
                            ),
                            decoration: BoxDecoration(
                              color: AppColors.navy950.withValues(alpha: 0.72),
                              borderRadius: BorderRadius.circular(10),
                            ),
                            child: Text(
                              photo.category,
                              style: const TextStyle(
                                fontSize: 9.5,
                                fontWeight: FontWeight.w700,
                                color: AppColors.gold300,
                              ),
                            ),
                          ),
                        ),
                        Positioned(
                          left: 0,
                          right: 0,
                          bottom: 0,
                          child: Container(
                            padding: const EdgeInsets.fromLTRB(12, 26, 12, 10),
                            decoration: BoxDecoration(
                              gradient: LinearGradient(
                                colors: [
                                  Colors.transparent,
                                  AppColors.navy950.withValues(alpha: 0.88),
                                ],
                                begin: Alignment.topCenter,
                                end: Alignment.bottomCenter,
                              ),
                            ),
                            child: Text(
                              photo.title.isNotEmpty
                                  ? photo.title
                                  : photo.category,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 12.5,
                                fontWeight: FontWeight.w700,
                                color: Colors.white,
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildQuickExploreGrid() {
    final shortcuts = [
      (
        Icons.menu_book_rounded,
        'Academics',
        const Color(0xFF1D4ED8),
        () => _push(const AcademicsScreen()),
      ),
      (
        Icons.apartment_rounded,
        'Facilities',
        const Color(0xFF0F766E),
        () => _push(const FacilitiesScreen()),
      ),
      (
        Icons.emoji_events_rounded,
        'Achievements',
        AppColors.gold600,
        () => _push(const AchievementsScreen()),
      ),
      (
        Icons.photo_library_rounded,
        'Gallery',
        const Color(0xFF9333EA),
        () => _push(GalleryScreen(api: widget.api)),
      ),
      (
        Icons.library_books_rounded,
        'Book List',
        const Color(0xFFBE123C),
        () => _push(BookListScreen(api: widget.api)),
      ),
      (
        Icons.verified_user_rounded,
        'Disclosure',
        AppColors.navy800,
        () => _push(MandatoryDisclosureScreen(api: widget.api)),
      ),
    ];

    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 26, 16, 0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const SectionHeader(
            eyebrow: 'Explore',
            title: 'Quick School Directory',
          ),
          const SizedBox(height: 12),
          GridView.count(
            crossAxisCount: 3,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            mainAxisSpacing: 10,
            crossAxisSpacing: 10,
            childAspectRatio: 1.02,
            children: shortcuts
                .map(
                  (item) => Material(
                    color: Colors.white,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(18),
                      side: const BorderSide(color: AppColors.border),
                    ),
                    clipBehavior: Clip.antiAlias,
                    child: InkWell(
                      onTap: item.$4,
                      child: Padding(
                        padding: const EdgeInsets.all(10),
                        child: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Container(
                              width: 44,
                              height: 44,
                              decoration: BoxDecoration(
                                color: item.$3.withValues(alpha: 0.1),
                                borderRadius: BorderRadius.circular(14),
                              ),
                              child: Icon(
                                item.$1,
                                color: item.$3,
                                size: 22,
                              ),
                            ),
                            const SizedBox(height: 8),
                            Text(
                              item.$2,
                              textAlign: TextAlign.center,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w800,
                                color: AppColors.navy900,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                )
                .toList(),
          ),
        ],
      ),
    );
  }

  Widget _buildSocialSection() {
    final channels = [
      (
        'YouTube',
        'School Moments',
        Icons.play_circle_fill_rounded,
        const Color(0xFFDC2626),
        SchoolConstants.youtube,
      ),
      (
        'Facebook',
        'Our Community',
        Icons.facebook_rounded,
        const Color(0xFF1D4ED8),
        SchoolConstants.facebook,
      ),
      (
        'Instagram',
        'Life at De-Paul',
        Icons.camera_alt_rounded,
        const Color(0xFFDB2777),
        SchoolConstants.instagram,
      ),
      (
        'WhatsApp',
        'School Channel',
        Icons.chat_rounded,
        const Color(0xFF059669),
        SchoolConstants.whatsappChannel,
      ),
    ];

    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 26, 16, 0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const SectionHeader(
            eyebrow: 'Stay Connected',
            title: 'Follow Our School Journey',
          ),
          const SizedBox(height: 12),
          GridView.count(
            crossAxisCount: 2,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            mainAxisSpacing: 10,
            crossAxisSpacing: 10,
            childAspectRatio: 2.02,
            children: channels.map((c) {
              return Material(
                color: Colors.white,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(18),
                  side: BorderSide(color: c.$4.withValues(alpha: 0.2)),
                ),
                clipBehavior: Clip.antiAlias,
                child: InkWell(
                  onTap: () => openExternalUrl(context, c.$5),
                  child: Padding(
                    padding: const EdgeInsets.all(12),
                    child: Row(
                      children: [
                        Container(
                          width: 40,
                          height: 40,
                          decoration: BoxDecoration(
                            color: c.$4.withValues(alpha: 0.12),
                            borderRadius: BorderRadius.circular(12),
                          ),
                          child: Icon(c.$3, color: c.$4, size: 22),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              Text(
                                c.$1.toUpperCase(),
                                style: TextStyle(
                                  fontSize: 10,
                                  fontWeight: FontWeight.w800,
                                  letterSpacing: 0.8,
                                  color: c.$4,
                                ),
                              ),
                              Text(
                                c.$2,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 12.5,
                                  fontWeight: FontWeight.w800,
                                  color: AppColors.navy900,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              );
            }).toList(),
          ),
        ],
      ),
    );
  }

  Widget _buildFooterCard() {
    return Container(
      margin: const EdgeInsets.fromLTRB(16, 26, 16, 24),
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          colors: [AppColors.navy950, AppColors.navy800],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
        borderRadius: BorderRadius.circular(24),
        boxShadow: AppShadows.elevated,
      ),
      child: Stack(
        children: [
          const Positioned.fill(
            child: CustomPaint(painter: CrestAuraPainter()),
          ),
          Padding(
            padding: const EdgeInsets.all(20),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    const SchoolCrest(size: 48, showBorder: true),
                    const SizedBox(width: 12),
                    const Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            SchoolConstants.name,
                            style: TextStyle(
                              fontSize: 15,
                              fontWeight: FontWeight.w800,
                              color: Colors.white,
                            ),
                          ),
                          Text(
                            'CBSE Aff. No. ${SchoolConstants.affiliation} · Code ${SchoolConstants.schoolCode}',
                            style: TextStyle(
                              fontSize: 11.5,
                              fontWeight: FontWeight.w600,
                              color: AppColors.gold300,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 14),
                const Text(
                  SchoolConstants.address,
                  style: TextStyle(
                    fontSize: 12.5,
                    height: 1.45,
                    color: AppColors.navy200,
                  ),
                ),
                const SizedBox(height: 14),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    ActionChip(
                      backgroundColor: AppColors.navy800,
                      side: const BorderSide(color: AppColors.navy600),
                      avatar: const Icon(Icons.phone_outlined,
                          size: 15, color: AppColors.gold300),
                      label: const Text(
                        'Call Office',
                        style:
                            TextStyle(color: AppColors.gold300, fontSize: 12),
                      ),
                      onPressed: () => openExternalUrl(
                          context, 'tel:${SchoolConstants.phoneHref}'),
                    ),
                    ActionChip(
                      backgroundColor: AppColors.navy800,
                      side: const BorderSide(color: AppColors.navy600),
                      avatar: const Icon(Icons.location_on_outlined,
                          size: 15, color: AppColors.gold300),
                      label: const Text(
                        'Google Maps',
                        style:
                            TextStyle(color: AppColors.gold300, fontSize: 12),
                      ),
                      onPressed: () =>
                          openExternalUrl(context, SchoolConstants.mapsUrl),
                    ),
                    ActionChip(
                      backgroundColor: AppColors.navy800,
                      side: const BorderSide(color: AppColors.navy600),
                      avatar: const Icon(Icons.menu_book_rounded,
                          size: 15, color: AppColors.gold300),
                      label: const Text(
                        'Magazine',
                        style:
                            TextStyle(color: AppColors.gold300, fontSize: 12),
                      ),
                      onPressed: () =>
                          openExternalUrl(context, SchoolConstants.magazine),
                    ),
                    ActionChip(
                      backgroundColor: AppColors.gold400,
                      side: const BorderSide(color: AppColors.gold400),
                      avatar: const Icon(Icons.mail_outline_rounded,
                          size: 15, color: AppColors.navy950),
                      label: const Text(
                        'Contact Us',
                        style: TextStyle(
                          color: AppColors.navy950,
                          fontSize: 12,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      onPressed: () => _push(ContactScreen(api: widget.api)),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _DiagonalGoldSlashPainter extends CustomPainter {
  final Color color;

  const _DiagonalGoldSlashPainter({required this.color});

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = color
      ..style = PaintingStyle.fill;
    final path = Path()
      ..moveTo(size.width * 0.35, 0)
      ..lineTo(size.width, 0)
      ..lineTo(size.width, size.height)
      ..lineTo(0, size.height)
      ..close();
    canvas.drawPath(path, paint);
  }

  @override
  bool shouldRepaint(covariant _DiagonalGoldSlashPainter oldDelegate) =>
      oldDelegate.color != color;
}

class _HeroStat extends StatelessWidget {
  final String value;
  final String label;

  const _HeroStat(this.value, this.label);

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          value,
          style: const TextStyle(
            fontSize: 18,
            fontWeight: FontWeight.w900,
            color: AppColors.gold300,
          ),
        ),
        const SizedBox(height: 2),
        Text(
          label.toUpperCase(),
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: const TextStyle(
            fontSize: 9,
            fontWeight: FontWeight.w700,
            letterSpacing: 0.4,
            color: AppColors.navy200,
          ),
        ),
      ],
    );
  }
}

class _MiniFactCard extends StatelessWidget {
  final IconData icon;
  final String label;
  final String value;

  const _MiniFactCard(this.icon, this.label, this.value);

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: AppColors.border),
        boxShadow: AppShadows.card,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Row(
            children: [
              Container(
                width: 28,
                height: 28,
                decoration: BoxDecoration(
                  color: AppColors.gold50,
                  borderRadius: BorderRadius.circular(9),
                ),
                child: Icon(icon, size: 15, color: AppColors.gold700),
              ),
              const SizedBox(width: 7),
              Expanded(
                child: Text(
                  label.toUpperCase(),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 10,
                    fontWeight: FontWeight.w800,
                    letterSpacing: 0.6,
                    color: AppColors.gold700,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 6),
          Text(
            value,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(
              fontSize: 12.5,
              fontWeight: FontWeight.w800,
              color: AppColors.navy900,
            ),
          ),
        ],
      ),
    );
  }
}

class _LeaderInitials extends StatelessWidget {
  final String role;

  const _LeaderInitials({required this.role});

  @override
  Widget build(BuildContext context) {
    return Container(
      color: AppColors.gold400,
      alignment: Alignment.center,
      child: Text(
        role.isNotEmpty ? role[0].toUpperCase() : 'L',
        style: const TextStyle(
          fontSize: 22,
          fontWeight: FontWeight.w900,
          color: AppColors.navy950,
        ),
      ),
    );
  }
}

class _TeacherInitials extends StatelessWidget {
  final String name;

  const _TeacherInitials({required this.name});

  @override
  Widget build(BuildContext context) {
    final parts = name.trim().split(RegExp(r'\s+')).where((e) => e.isNotEmpty);
    final initials = parts.take(2).map((p) => p[0].toUpperCase()).join();
    return Container(
      color: AppColors.navy800,
      alignment: Alignment.center,
      child: Text(
        initials.isNotEmpty ? initials : 'T',
        style: const TextStyle(
          fontSize: 20,
          fontWeight: FontWeight.w800,
          color: AppColors.gold300,
        ),
      ),
    );
  }
}
