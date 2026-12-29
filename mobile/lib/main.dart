import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'config/school_data.dart';
import 'screens/admission_screen.dart';
import 'screens/exam_results_screen.dart';
import 'screens/home_screen.dart';
import 'screens/more_screen.dart';
import 'screens/splash_screen.dart';
import 'screens/updates_screen.dart';
import 'services/api_service.dart';
import 'theme/app_theme.dart';
import 'widgets/common_widgets.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setSystemUIOverlayStyle(
    const SystemUiOverlayStyle(
      statusBarColor: Colors.transparent,
      statusBarIconBrightness: Brightness.light,
    ),
  );
  final apiService = ApiService();
  runApp(DePaulSchoolApp(api: apiService));
}

class DePaulSchoolApp extends StatelessWidget {
  final ApiService api;
  final bool showSplash;

  const DePaulSchoolApp({
    super.key,
    required this.api,
    this.showSplash = true,
  });

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: api,
      builder: (context, _) {
        return MaterialApp(
          title: SchoolConstants.shortName,
          debugShowCheckedModeBanner: false,
          theme: AppTheme.lightTheme,
          home: showSplash ? SplashScreen(api: api) : AppShell(api: api),
        );
      },
    );
  }
}

class AppShell extends StatefulWidget {
  final ApiService api;

  const AppShell({super.key, required this.api});

  @override
  State<AppShell> createState() => _AppShellState();
}

class _AppShellState extends State<AppShell> {
  int _currentIndex = 0;

  void _selectTab(int index) {
    if (_currentIndex == index) return;
    HapticFeedback.selectionClick();
    setState(() => _currentIndex = index);
  }

  @override
  Widget build(BuildContext context) {
    final pages = [
      HomeScreen(api: widget.api, onSelectTab: _selectTab),
      UpdatesScreen(api: widget.api),
      ExamResultsScreen(api: widget.api),
      AdmissionScreen(api: widget.api),
      MoreScreen(api: widget.api),
    ];

    const titles = [
      'De-Paul School, Asika',
      'Notices & Events',
      'Exam Results',
      'Admission',
      'School Directory',
    ];

    const navItems = [
      (Icons.home_outlined, Icons.home_rounded, 'Home'),
      (Icons.campaign_outlined, Icons.campaign_rounded, 'Updates'),
      (Icons.assignment_outlined, Icons.assignment_rounded, 'Results'),
      (Icons.school_outlined, Icons.school_rounded, 'Admission'),
      (Icons.grid_view_outlined, Icons.grid_view_rounded, 'More'),
    ];

    return Scaffold(
      appBar: AppBar(
        backgroundColor: AppColors.navy950,
        titleSpacing: 14,
        bottom: PreferredSize(
          preferredSize: const Size.fromHeight(1.5),
          child: Container(
            height: 1.5,
            decoration: BoxDecoration(
              gradient: LinearGradient(
                colors: [
                  AppColors.gold400.withValues(alpha: 0.7),
                  AppColors.gold400.withValues(alpha: 0.12),
                ],
              ),
            ),
          ),
        ),
        title: Row(
          children: [
            const SchoolCrest(size: 38, showBorder: true),
            const SizedBox(width: 11),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    titles[_currentIndex],
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.w800,
                      color: Colors.white,
                      letterSpacing: 0.1,
                    ),
                  ),
                  const SizedBox(height: 1),
                  const Text(
                    'CBSE Affiliation No. ${SchoolConstants.affiliation}',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 10.5,
                      fontWeight: FontWeight.w600,
                      color: AppColors.gold300,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
        actions: [
          _HeaderIconPill(
            tooltip: 'Call School Office',
            icon: Icons.phone_outlined,
            onPressed: () =>
                openExternalUrl(context, 'tel:${SchoolConstants.phoneHref}'),
          ),
          const SizedBox(width: 12),
        ],
      ),
      body: IndexedStack(
        index: _currentIndex,
        children: pages,
      ),
      bottomNavigationBar: SafeArea(
        top: false,
        child: Container(
          margin: const EdgeInsets.fromLTRB(12, 0, 12, 10),
          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 6),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(24),
            border: Border.all(color: AppColors.border),
            boxShadow: AppShadows.floatingDock,
          ),
          child: Row(
            children: List.generate(navItems.length, (i) {
              final item = navItems[i];
              final selected = _currentIndex == i;
              return Expanded(
                child: Semantics(
                  button: true,
                  selected: selected,
                  child: InkWell(
                    borderRadius: BorderRadius.circular(18),
                    onTap: () => _selectTab(i),
                    child: AnimatedContainer(
                      duration: const Duration(milliseconds: 220),
                      curve: Curves.easeOutCubic,
                      padding: const EdgeInsets.symmetric(
                        vertical: 7,
                        horizontal: 4,
                      ),
                      decoration: BoxDecoration(
                        color: selected
                            ? AppColors.navy900
                            : Colors.transparent,
                        borderRadius: BorderRadius.circular(18),
                      ),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(
                            selected ? item.$2 : item.$1,
                            size: 21,
                            color: selected
                                ? AppColors.gold300
                                : AppColors.textMuted,
                          ),
                          const SizedBox(height: 3),
                          Text(
                            item.$3,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontSize: 10.5,
                              fontWeight: selected
                                  ? FontWeight.w800
                                  : FontWeight.w600,
                              color: selected
                                  ? Colors.white
                                  : AppColors.textMuted,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              );
            }),
          ),
        ),
      ),
    );
  }
}

class _HeaderIconPill extends StatelessWidget {
  final String tooltip;
  final IconData icon;
  final VoidCallback onPressed;

  const _HeaderIconPill({
    required this.tooltip,
    required this.icon,
    required this.onPressed,
  });

  @override
  Widget build(BuildContext context) {
    return Tooltip(
      message: tooltip,
      child: InkWell(
        onTap: onPressed,
        borderRadius: BorderRadius.circular(12),
        child: Container(
          width: 38,
          height: 38,
          decoration: BoxDecoration(
            color: Colors.white.withValues(alpha: 0.1),
            borderRadius: BorderRadius.circular(12),
            border: Border.all(
              color: Colors.white.withValues(alpha: 0.14),
            ),
          ),
          child: Icon(icon, size: 19, color: Colors.white),
        ),
      ),
    );
  }
}
