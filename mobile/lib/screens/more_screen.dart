import 'package:flutter/material.dart';

import '../config/school_data.dart';
import '../services/api_service.dart';
import '../theme/app_theme.dart';
import '../widgets/common_widgets.dart';
import 'admin_screens.dart';
import 'secondary_screens.dart';

class MoreScreen extends StatelessWidget {
  final ApiService api;

  const MoreScreen({super.key, required this.api});

  void _push(BuildContext context, Widget page) {
    Navigator.push(context, MaterialPageRoute(builder: (_) => page));
  }

  @override
  Widget build(BuildContext context) {
    final items = [
      (
        Icons.info_outline_rounded,
        'About Us',
        'Our story, vision, mission and core values',
        AppColors.navy800,
        () => _push(context, const AboutScreen()),
      ),
      (
        Icons.menu_book_outlined,
        'Academics',
        'CBSE curriculum stages and teaching approach',
        const Color(0xFF1D4ED8),
        () => _push(context, const AcademicsScreen()),
      ),
      (
        Icons.apartment_rounded,
        'Campus & Facilities',
        'Laboratories, library, playground, auditorium & transport',
        const Color(0xFF0F766E),
        () => _push(context, const FacilitiesScreen()),
      ),
      (
        Icons.emoji_events_outlined,
        'Achievements & Activities',
        'Student honours, sports, culture & co-curricular life',
        AppColors.gold600,
        () => _push(context, const AchievementsScreen()),
      ),
      (
        Icons.photo_library_outlined,
        'Photo Gallery',
        'Campus memories, events and school activities',
        const Color(0xFF9333EA),
        () => _push(context, GalleryScreen(api: api)),
      ),
      (
        Icons.library_books_outlined,
        'Book List 2026-27',
        'Class-wise prescribed textbooks and publishers',
        const Color(0xFFBE123C),
        () => _push(context, BookListScreen(api: api)),
      ),
      (
        Icons.verified_user_outlined,
        'Mandatory Disclosure',
        'Official CBSE records, documents, staff & infrastructure',
        AppColors.navy700,
        () => _push(context, MandatoryDisclosureScreen(api: api)),
      ),
      (
        Icons.account_balance_outlined,
        'Affiliation',
        'CBSE Affiliation No. ${SchoolConstants.affiliation}',
        AppColors.gold700,
        () => _push(context, const AffiliationScreen()),
      ),
      (
        Icons.contact_phone_outlined,
        'Contact Us',
        'Address, phone, email, Google Maps & enquiry',
        const Color(0xFF059669),
        () => _push(context, ContactScreen(api: api)),
      ),
    ];

    return ListView(
      padding: EdgeInsets.zero,
      children: [
        Container(
          decoration: const BoxDecoration(
            gradient: LinearGradient(
              colors: [AppColors.navy950, AppColors.navy800],
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
            ),
            borderRadius: BorderRadius.vertical(bottom: Radius.circular(28)),
          ),
          clipBehavior: Clip.antiAlias,
          child: Stack(
            children: [
              const Positioned.fill(
                child: CustomPaint(painter: CrestAuraPainter()),
              ),
              const Padding(
                padding: EdgeInsets.fromLTRB(20, 20, 20, 24),
                child: Row(
                  children: [
                    SchoolCrest(size: 60, showBorder: true),
                    SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            SchoolConstants.name,
                            style: TextStyle(
                              fontSize: 16.5,
                              fontWeight: FontWeight.w800,
                              color: Colors.white,
                            ),
                          ),
                          SizedBox(height: 4),
                          Text(
                            'Asika · Ganjam · Odisha · CBSE Aff. ${SchoolConstants.affiliation}',
                            style: TextStyle(
                              fontSize: 12,
                              color: AppColors.gold300,
                              fontWeight: FontWeight.w600,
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
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text(
                'SCHOOL DIRECTORY & RESOURCES',
                style: TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w800,
                  letterSpacing: 1.4,
                  color: AppColors.textMuted,
                ),
              ),
              const SizedBox(height: 10),
              ...items.map(
                (item) => Container(
                  margin: const EdgeInsets.only(bottom: 9),
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(18),
                    boxShadow: AppShadows.card,
                  ),
                  child: Material(
                    color: Colors.white,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(18),
                      side: const BorderSide(color: AppColors.border),
                    ),
                    clipBehavior: Clip.antiAlias,
                    child: ListTile(
                      leading: Container(
                        width: 44,
                        height: 44,
                        decoration: BoxDecoration(
                          color: item.$4.withValues(alpha: 0.1),
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: Icon(item.$1, color: item.$4, size: 22),
                      ),
                      title: Text(
                        item.$2,
                        style: const TextStyle(
                          fontWeight: FontWeight.w800,
                          fontSize: 14.5,
                          color: AppColors.navy900,
                        ),
                      ),
                      subtitle: Text(
                        item.$3,
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppColors.textSecondary,
                        ),
                      ),
                      trailing: const Icon(
                        Icons.chevron_right_rounded,
                        color: AppColors.textMuted,
                      ),
                      onTap: item.$5,
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 14),
              const Text(
                'ADMINISTRATION',
                style: TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w800,
                  letterSpacing: 1.4,
                  color: AppColors.textMuted,
                ),
              ),
              const SizedBox(height: 10),
              Container(
                margin: const EdgeInsets.only(bottom: 9),
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(18),
                  boxShadow: AppShadows.card,
                ),
                child: Material(
                  color: Colors.white,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(18),
                    side: const BorderSide(color: AppColors.border),
                  ),
                  clipBehavior: Clip.antiAlias,
                  child: ListTile(
                    leading: Container(
                      width: 44,
                      height: 44,
                      decoration: BoxDecoration(
                        color: AppColors.gold100,
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: const Icon(
                        Icons.admin_panel_settings_outlined,
                        color: AppColors.navy900,
                      ),
                    ),
                    title: Text(
                      api.isAdminLoggedIn ? 'Admin Dashboard' : 'Admin Login',
                      style: const TextStyle(
                        fontWeight: FontWeight.w800,
                        fontSize: 14.5,
                        color: AppColors.navy900,
                      ),
                    ),
                    subtitle: const Text(
                      'Manage notices, events and admission enquiries',
                      style: TextStyle(
                        fontSize: 12,
                        color: AppColors.textSecondary,
                      ),
                    ),
                    trailing: const Icon(
                      Icons.chevron_right_rounded,
                      color: AppColors.textMuted,
                    ),
                    onTap: () {
                      if (api.isAdminLoggedIn) {
                        _push(context, AdminDashboardScreen(api: api));
                      } else {
                        _push(context, AdminLoginScreen(api: api));
                      }
                    },
                  ),
                ),
              ),
              const SizedBox(height: 18),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                alignment: WrapAlignment.center,
                children: [
                  ActionChip(
                    avatar: const Icon(Icons.play_arrow_rounded,
                        size: 17, color: Colors.red),
                    label: const Text('YouTube'),
                    onPressed: () =>
                        openExternalUrl(context, SchoolConstants.youtube),
                  ),
                  ActionChip(
                    avatar: const Icon(Icons.facebook_rounded,
                        size: 17, color: Color(0xFF1D4ED8)),
                    label: const Text('Facebook'),
                    onPressed: () =>
                        openExternalUrl(context, SchoolConstants.facebook),
                  ),
                  ActionChip(
                    avatar: const Icon(Icons.menu_book_rounded,
                        size: 17, color: AppColors.navy800),
                    label: const Text('Magazine'),
                    onPressed: () =>
                        openExternalUrl(context, SchoolConstants.magazine),
                  ),
                  ActionChip(
                    avatar: const Icon(Icons.location_on_outlined,
                        size: 17, color: AppColors.gold700),
                    label: const Text('Campus Map'),
                    onPressed: () =>
                        openExternalUrl(context, SchoolConstants.mapsUrl),
                  ),
                ],
              ),
              const SizedBox(height: 24),
            ],
          ),
        ),
      ],
    );
  }
}
