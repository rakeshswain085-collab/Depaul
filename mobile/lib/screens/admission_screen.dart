import 'package:flutter/material.dart';

import '../config/school_data.dart';
import '../services/api_service.dart';
import '../theme/app_theme.dart';
import '../widgets/common_widgets.dart';
import '../widgets/enquiry_form_card.dart';

class AdmissionScreen extends StatelessWidget {
  final ApiService api;

  const AdmissionScreen({super.key, required this.api});

  @override
  Widget build(BuildContext context) {
    final infoItems = [
      (
        'STEP 01',
        Icons.edit_document,
        'Application',
        SchoolConstants.admissionInfo['application']!,
      ),
      (
        'STEP 02',
        Icons.calendar_month_rounded,
        'Schedule',
        SchoolConstants.admissionInfo['schedule']!,
      ),
      (
        'STEP 03',
        Icons.folder_copy_rounded,
        'Documents',
        SchoolConstants.admissionInfo['documents']!,
      ),
      (
        'STEP 04',
        Icons.support_agent_rounded,
        'Enquiry',
        SchoolConstants.admissionInfo['contact']!,
      ),
    ];

    return ListView(
      padding: EdgeInsets.zero,
      children: [
        PageBanner(
          eyebrow: 'Admission',
          title: 'Admission Information',
          subtitle: SchoolConstants.admissionInfo['intro']!,
        ),
        Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const SectionHeader(
                eyebrow: 'Important Information',
                title: 'How to Apply',
                description:
                    'Review the admission steps below or submit an enquiry for the current academic session.',
              ),
              const SizedBox(height: 14),
              ...infoItems.map(
                (item) => Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: InfoGridCard(
                    stepNumber: item.$1,
                    icon: item.$2,
                    accentColor: AppColors.navy800,
                    title: item.$3,
                    description: item.$4,
                  ),
                ),
              ),
              const SizedBox(height: 8),
              Container(
                clipBehavior: Clip.antiAlias,
                decoration: BoxDecoration(
                  gradient: const LinearGradient(
                    colors: [AppColors.navy950, AppColors.navy800],
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                  ),
                  borderRadius: BorderRadius.circular(22),
                  boxShadow: AppShadows.elevated,
                ),
                child: Stack(
                  children: [
                    const Positioned.fill(
                      child: CustomPaint(painter: CrestAuraPainter()),
                    ),
                    Padding(
                      padding: const EdgeInsets.all(18),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            'ADMISSION ENQUIRY OFFICE',
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w800,
                              letterSpacing: 1.4,
                              color: AppColors.gold300,
                            ),
                          ),
                          const SizedBox(height: 8),
                          const Text(
                            'For admission-related information, contact the school office during working hours or submit the enquiry form below.',
                            style: TextStyle(
                              fontSize: 13,
                              height: 1.5,
                              color: AppColors.navy100,
                            ),
                          ),
                          const SizedBox(height: 14),
                          Wrap(
                            spacing: 10,
                            runSpacing: 8,
                            children: [
                              ElevatedButton.icon(
                                onPressed: () => openExternalUrl(
                                  context,
                                  'tel:${SchoolConstants.phoneHref}',
                                ),
                                style: ElevatedButton.styleFrom(
                                  backgroundColor: AppColors.gold400,
                                  foregroundColor: AppColors.navy950,
                                  minimumSize: const Size(0, 42),
                                ),
                                icon:
                                    const Icon(Icons.phone_outlined, size: 17),
                                label: const Text(SchoolConstants.phone),
                              ),
                              OutlinedButton.icon(
                                onPressed: () => openExternalUrl(
                                  context,
                                  'mailto:${SchoolConstants.email}',
                                ),
                                style: OutlinedButton.styleFrom(
                                  foregroundColor: Colors.white,
                                  side: const BorderSide(
                                      color: AppColors.navy400),
                                  minimumSize: const Size(0, 42),
                                ),
                                icon:
                                    const Icon(Icons.email_outlined, size: 17),
                                label: const Text('Email Office'),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              EnquiryFormCard(api: api),
              const SizedBox(height: 16),
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(color: AppColors.border),
                  boxShadow: AppShadows.card,
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        const Text(
                          'OPENING HOURS',
                          style: TextStyle(
                            fontSize: 11.5,
                            fontWeight: FontWeight.w800,
                            letterSpacing: 1.2,
                            color: AppColors.navy800,
                          ),
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(
                              horizontal: 10, vertical: 4),
                          decoration: BoxDecoration(
                            color: AppColors.gold50,
                            borderRadius: BorderRadius.circular(20),
                          ),
                          child: const Text(
                            'Office Hours',
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w700,
                              color: AppColors.gold700,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 10),
                    ...SchoolConstants.openingHours.map((row) {
                      final isClosed = row['hours'] == 'Closed';
                      return Padding(
                        padding: const EdgeInsets.symmetric(vertical: 7),
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Text(
                              row['days']!,
                              style: const TextStyle(
                                fontSize: 13.5,
                                color: AppColors.textSecondary,
                              ),
                            ),
                            Text(
                              row['hours']!,
                              style: TextStyle(
                                fontSize: 13.5,
                                fontWeight: FontWeight.w800,
                                color: isClosed
                                    ? AppColors.danger
                                    : AppColors.navy900,
                              ),
                            ),
                          ],
                        ),
                      );
                    }),
                  ],
                ),
              ),
              const SizedBox(height: 24),
            ],
          ),
        ),
      ],
    );
  }
}
