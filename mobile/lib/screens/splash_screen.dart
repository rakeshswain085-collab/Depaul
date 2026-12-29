import 'package:flutter/material.dart';

import '../config/school_data.dart';
import '../main.dart';
import '../services/api_service.dart';
import '../theme/app_theme.dart';
import '../widgets/common_widgets.dart';

class SplashScreen extends StatefulWidget {
  final ApiService api;

  const SplashScreen({super.key, required this.api});

  @override
  State<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends State<SplashScreen>
    with TickerProviderStateMixin {
  late final AnimationController _entranceController;
  late final AnimationController _orbitController;
  late final Animation<double> _fadeAnimation;
  late final Animation<Offset> _textSlideAnimation;
  late final Animation<double> _ringScaleAnimation;

  @override
  void initState() {
    super.initState();
    _entranceController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 700),
    );
    _orbitController = AnimationController(
      vsync: this,
      duration: const Duration(seconds: 18),
    )..repeat();

    _fadeAnimation = CurvedAnimation(
      parent: _entranceController,
      curve: Curves.easeOutCubic,
    );
    _textSlideAnimation = Tween<Offset>(
      begin: const Offset(0, 0.08),
      end: Offset.zero,
    ).animate(
      CurvedAnimation(parent: _entranceController, curve: Curves.easeOutCubic),
    );
    _ringScaleAnimation = Tween<double>(begin: 0.9, end: 1.0).animate(
      CurvedAnimation(parent: _entranceController, curve: Curves.easeOutCubic),
    );

    _entranceController.forward();
    _bootstrap();
  }

  @override
  void dispose() {
    _entranceController.dispose();
    _orbitController.dispose();
    super.dispose();
  }

  Future<void> _bootstrap() async {
    await Future.wait([
      widget.api.init(),
      Future<void>.delayed(const Duration(milliseconds: 1400)),
    ]);
    if (!mounted) return;
    Navigator.of(context).pushReplacement(
      PageRouteBuilder(
        transitionDuration: const Duration(milliseconds: 420),
        pageBuilder: (_, _, _) => AppShell(api: widget.api),
        transitionsBuilder: (_, animation, _, child) => FadeTransition(
          opacity: animation,
          child: child,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.navy900,
      body: Container(
        width: double.infinity,
        height: double.infinity,
        decoration: const BoxDecoration(
          gradient: RadialGradient(
            center: Alignment.center,
            radius: 1.0,
            colors: [
              Color(0xFF0E244B),
              AppColors.navy900,
              AppColors.navy950,
            ],
            stops: [0.0, 0.52, 1.0],
          ),
        ),
        child: LayoutBuilder(
          builder: (context, constraints) {
            final centerY = constraints.maxHeight / 2;
            const ringSize = 176.0;
            const crestSize = 136.0;
            final bottomAvailable =
                (constraints.maxHeight - centerY - (ringSize / 2) - 82)
                    .clamp(72.0, 260.0);

            return Stack(
              fit: StackFit.expand,
              children: [
                // Symmetric radial aura centered behind the crest
                const CustomPaint(painter: _SplashHaloPainter()),

                // Exact geometric center: Crest stays locked from native splash
                Center(
                  child: SizedBox(
                    width: ringSize,
                    height: ringSize,
                    child: Stack(
                      alignment: Alignment.center,
                      children: [
                        FadeTransition(
                          opacity: _fadeAnimation,
                          child: ScaleTransition(
                            scale: _ringScaleAnimation,
                            child: RotationTransition(
                              turns: _orbitController,
                              child: CustomPaint(
                                size: const Size(ringSize, ringSize),
                                painter: DashedRingPainter(
                                  color:
                                      AppColors.gold400.withValues(alpha: 0.55),
                                  strokeWidth: 1.8,
                                  dashCount: 28,
                                ),
                              ),
                            ),
                          ),
                        ),
                        Container(
                          padding: const EdgeInsets.all(4.5),
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            border: Border.all(
                              color: AppColors.gold400,
                              width: 2.4,
                            ),
                            boxShadow: [
                              BoxShadow(
                                color:
                                    AppColors.gold400.withValues(alpha: 0.22),
                                blurRadius: 34,
                                spreadRadius: 3,
                              ),
                            ],
                          ),
                          child: const SchoolCrest(size: crestSize),
                        ),
                      ],
                    ),
                  ),
                ),

                // School title & tagline cleanly anchored below the crest
                Positioned(
                  left: 24,
                  right: 24,
                  top: centerY + (ringSize / 2) + 20,
                  child: ConstrainedBox(
                    constraints: BoxConstraints(maxHeight: bottomAvailable),
                    child: FadeTransition(
                      opacity: _fadeAnimation,
                      child: SlideTransition(
                        position: _textSlideAnimation,
                        child: FittedBox(
                          fit: BoxFit.scaleDown,
                          alignment: Alignment.topCenter,
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              const Text(
                                'DE-PAUL SENIOR\nSECONDARY SCHOOL',
                                textAlign: TextAlign.center,
                                style: TextStyle(
                                  fontSize: 22.5,
                                  fontWeight: FontWeight.w900,
                                  height: 1.2,
                                  letterSpacing: 0.7,
                                  color: Colors.white,
                                ),
                              ),
                              const SizedBox(height: 10),
                              Container(
                                width: 42,
                                height: 2.5,
                                decoration: BoxDecoration(
                                  gradient: const LinearGradient(
                                    colors: [
                                      AppColors.gold400,
                                      AppColors.gold200,
                                    ],
                                  ),
                                  borderRadius: BorderRadius.circular(4),
                                ),
                              ),
                              const SizedBox(height: 10),
                              const Text(
                                'ASIKA · GANJAM · ODISHA',
                                textAlign: TextAlign.center,
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w700,
                                  letterSpacing: 2.0,
                                  color: AppColors.navy200,
                                ),
                              ),
                              const SizedBox(height: 10),
                              Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 14,
                                  vertical: 5.5,
                                ),
                                decoration: BoxDecoration(
                                  color: Colors.white.withValues(alpha: 0.06),
                                  borderRadius: BorderRadius.circular(14),
                                  border: Border.all(
                                    color: Colors.white.withValues(alpha: 0.1),
                                  ),
                                ),
                                child: const Text(
                                  SchoolConstants.tagline,
                                  textAlign: TextAlign.center,
                                  style: TextStyle(
                                    fontSize: 12.5,
                                    fontWeight: FontWeight.w700,
                                    color: AppColors.gold300,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
                ),

                // Subtle bottom loader
                SafeArea(
                  child: Align(
                    alignment: Alignment.bottomCenter,
                    child: Padding(
                      padding: const EdgeInsets.only(bottom: 28),
                      child: FadeTransition(
                        opacity: _fadeAnimation,
                        child: SizedBox(
                          width: 104,
                          child: ClipRRect(
                            borderRadius: BorderRadius.circular(8),
                            child: LinearProgressIndicator(
                              minHeight: 3.2,
                              backgroundColor:
                                  Colors.white.withValues(alpha: 0.14),
                              color: AppColors.gold400,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _SplashHaloPainter extends CustomPainter {
  const _SplashHaloPainter();

  @override
  void paint(Canvas canvas, Size size) {
    final center = Offset(size.width / 2, size.height / 2);

    final glowPaint = Paint()
      ..shader = RadialGradient(
        colors: [
          AppColors.gold400.withValues(alpha: 0.14),
          AppColors.gold400.withValues(alpha: 0.04),
          Colors.transparent,
        ],
        stops: const [0.0, 0.45, 1.0],
      ).createShader(
        Rect.fromCircle(center: center, radius: size.width * 0.52),
      );
    canvas.drawCircle(center, size.width * 0.52, glowPaint);

    final ringPaint = Paint()
      ..color = AppColors.gold400.withValues(alpha: 0.08)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.0;

    canvas.drawCircle(center, 118, ringPaint);
    canvas.drawCircle(
      center,
      158,
      ringPaint..color = AppColors.gold400.withValues(alpha: 0.04),
    );
  }

  @override
  bool shouldRepaint(covariant _SplashHaloPainter oldDelegate) => false;
}
