import 'package:flutter/material.dart';

import '../config/school_data.dart';
import '../models/models.dart';
import '../services/api_service.dart';
import '../theme/app_theme.dart';
import '../widgets/common_widgets.dart';

class ExamResultsScreen extends StatefulWidget {
  final ApiService api;

  const ExamResultsScreen({super.key, required this.api});

  @override
  State<ExamResultsScreen> createState() => _ExamResultsScreenState();
}

class _ExamResultsScreenState extends State<ExamResultsScreen> {
  String _academicYear = SchoolConstants.academicYears.first;
  String? _className;
  ExaminationOption? _selectedExam;
  final _rollCtrl = TextEditingController();

  List<ExaminationOption> _examinations = [];
  bool _loadingExams = false;
  bool _loadingResult = false;
  String? _examError;
  String? _lookupError;
  ExamResult? _result;

  @override
  void dispose() {
    _rollCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadExaminations() async {
    if (_className == null || _className!.isEmpty) return;
    setState(() {
      _loadingExams = true;
      _examinations = [];
      _selectedExam = null;
      _examError = null;
      _result = null;
      _lookupError = null;
    });

    try {
      final list = await widget.api.fetchExaminations(
        academicYear: _academicYear,
        className: _className!,
      );
      if (!mounted) return;
      setState(() {
        _examinations = list;
        if (list.isEmpty) {
          _examError =
              'No published examinations are available for this class and academic year.';
        } else {
          _selectedExam = list.first;
        }
      });
    } catch (err) {
      if (!mounted) return;
      setState(() {
        _examError = err is ApiException
            ? err.message
            : 'Unable to load examinations. Please check server connection.';
      });
    } finally {
      if (mounted) setState(() => _loadingExams = false);
    }
  }

  Future<void> _submitLookup() async {
    FocusScope.of(context).unfocus();
    setState(() {
      _result = null;
      _lookupError = null;
    });

    if (_className == null ||
        _selectedExam == null ||
        _rollCtrl.text.trim().isEmpty) {
      setState(() {
        _lookupError =
            'Please select your class and examination, and enter your roll or serial number.';
      });
      return;
    }

    setState(() => _loadingResult = true);
    try {
      final res = await widget.api.lookupExamResult(
        academicYear: _academicYear,
        className: _className!,
        examination: _selectedExam!,
        rollNumber: _rollCtrl.text.trim(),
      );
      if (!mounted) return;
      setState(() => _result = res);
    } catch (err) {
      if (!mounted) return;
      setState(() {
        _lookupError = err is ApiException
            ? err.message
            : 'Unable to retrieve the result. Check your connection and try again.';
      });
    } finally {
      if (mounted) setState(() => _loadingResult = false);
    }
  }

  void _reset() {
    setState(() {
      _rollCtrl.clear();
      _result = null;
      _lookupError = null;
    });
  }

  String _classLabel(String value) {
    for (final item in SchoolConstants.schoolClasses) {
      if (item['value'] == value) return item['label']!;
    }
    return value;
  }

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: EdgeInsets.zero,
      children: [
        const PageBanner(
          eyebrow: 'Student Portal',
          title: 'Examination Results',
          subtitle:
              'Select your academic year, class and examination, then enter your roll or serial number to view your official marksheet.',
        ),
        Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Container(
                padding: const EdgeInsets.all(18),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(color: AppColors.border),
                  boxShadow: AppShadows.card,
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const Row(
                      children: [
                        Icon(
                          Icons.manage_search_rounded,
                          color: AppColors.navy800,
                          size: 20,
                        ),
                        SizedBox(width: 8),
                        Text(
                          'Result Lookup',
                          style: TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w800,
                            color: AppColors.navy900,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 16),
                    DropdownButtonFormField<String>(
                      initialValue: _academicYear,
                      decoration: const InputDecoration(
                        labelText: 'Academic Year',
                        prefixIcon: Icon(Icons.calendar_today_outlined, size: 19),
                      ),
                      items: SchoolConstants.academicYears
                          .map((y) => DropdownMenuItem(value: y, child: Text(y)))
                          .toList(),
                      onChanged: (val) {
                        if (val != null) {
                          setState(() => _academicYear = val);
                          _loadExaminations();
                        }
                      },
                    ),
                    const SizedBox(height: 14),
                    DropdownButtonFormField<String>(
                      initialValue: _className,
                      hint: const Text('Select class'),
                      decoration: const InputDecoration(
                        labelText: 'Class',
                        prefixIcon: Icon(Icons.class_outlined, size: 19),
                      ),
                      items: SchoolConstants.schoolClasses
                          .map((c) => DropdownMenuItem(
                                value: c['value'],
                                child: Text(c['label']!),
                              ))
                          .toList(),
                      onChanged: (val) {
                        setState(() => _className = val);
                        _loadExaminations();
                      },
                    ),
                    const SizedBox(height: 14),
                    DropdownButtonFormField<ExaminationOption>(
                      initialValue: _selectedExam,
                      isExpanded: true,
                      hint: Text(_loadingExams
                          ? 'Loading examinations...'
                          : 'Select examination'),
                      decoration: const InputDecoration(
                        labelText: 'Examination',
                        prefixIcon: Icon(Icons.assignment_outlined, size: 19),
                      ),
                      items: _examinations
                          .map((exam) => DropdownMenuItem(
                                value: exam,
                                child: Text(exam.examinationName),
                              ))
                          .toList(),
                      onChanged: (_className == null || _loadingExams)
                          ? null
                          : (val) {
                              setState(() {
                                _selectedExam = val;
                                _result = null;
                                _lookupError = null;
                              });
                            },
                    ),
                    if (_examError != null) ...[
                      const SizedBox(height: 10),
                      StatusBanner(
                        message: _examError!,
                        onConfigure: _loadExaminations,
                      ),
                    ],
                    const SizedBox(height: 14),
                    TextFormField(
                      controller: _rollCtrl,
                      textInputAction: TextInputAction.done,
                      onFieldSubmitted: (_) => _submitLookup(),
                      decoration: const InputDecoration(
                        labelText: 'Roll / Serial Number',
                        hintText: 'Enter your roll or serial number',
                        prefixIcon: Icon(Icons.badge_outlined, size: 19),
                      ),
                    ),
                    if (_lookupError != null) ...[
                      const SizedBox(height: 12),
                      Container(
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: AppColors.dangerSoft,
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(
                              color: AppColors.danger.withValues(alpha: 0.3)),
                        ),
                        child: Row(
                          children: [
                            const Icon(Icons.error_outline_rounded,
                                color: AppColors.danger, size: 18),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                _lookupError!,
                                style: const TextStyle(
                                  color: AppColors.danger,
                                  fontSize: 12.5,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                    const SizedBox(height: 16),
                    Row(
                      children: [
                        Expanded(
                          child: ElevatedButton.icon(
                            onPressed: (_loadingResult || _loadingExams)
                                ? null
                                : _submitLookup,
                            icon: _loadingResult
                                ? const SizedBox(
                                    width: 18,
                                    height: 18,
                                    child: CircularProgressIndicator(
                                      strokeWidth: 2.2,
                                      color: Colors.white,
                                    ),
                                  )
                                : const Icon(Icons.search_rounded, size: 18),
                            label: Text(_loadingResult
                                ? 'Fetching...'
                                : 'View Result'),
                          ),
                        ),
                        const SizedBox(width: 10),
                        OutlinedButton(
                          onPressed: _reset,
                          child: const Text('Reset'),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              if (_result != null) ...[
                const SizedBox(height: 20),
                _ResultMarksheetCard(
                  result: _result!,
                  classLabel: _classLabel(_result!.className),
                ),
              ],
            ],
          ),
        ),
      ],
    );
  }
}

class _ResultMarksheetCard extends StatelessWidget {
  final ExamResult result;
  final String classLabel;

  const _ResultMarksheetCard({
    required this.result,
    required this.classLabel,
  });

  @override
  Widget build(BuildContext context) {
    final isPass = result.resultStatus.toLowerCase() == 'pass';
    final isFail = result.resultStatus.toLowerCase() == 'fail';
    final pct = (double.tryParse(result.percentage) ?? 0).clamp(0.0, 100.0);

    return Container(
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(22),
        border: Border.all(color: AppColors.border),
        boxShadow: AppShadows.elevated,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: double.infinity,
            decoration: const BoxDecoration(
              gradient: LinearGradient(
                colors: [AppColors.navy950, AppColors.navy800],
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
              ),
            ),
            padding: const EdgeInsets.all(18),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    const SchoolCrest(size: 40, showBorder: true),
                    const SizedBox(width: 12),
                    const Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'DE-PAUL SENIOR SECONDARY SCHOOL',
                            style: TextStyle(
                              fontSize: 10.5,
                              fontWeight: FontWeight.w800,
                              letterSpacing: 1.2,
                              color: AppColors.gold300,
                            ),
                          ),
                          Text(
                            'OFFICIAL STATEMENT OF MARKS',
                            style: TextStyle(
                              fontSize: 11,
                              color: AppColors.navy200,
                            ),
                          ),
                        ],
                      ),
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 10, vertical: 5),
                      decoration: BoxDecoration(
                        color: isPass
                            ? AppColors.successSoft
                            : isFail
                                ? AppColors.dangerSoft
                                : AppColors.gold100,
                        borderRadius: BorderRadius.circular(20),
                      ),
                      child: Text(
                        result.resultStatus.toUpperCase(),
                        style: TextStyle(
                          fontSize: 10.5,
                          fontWeight: FontWeight.w900,
                          color: isPass
                              ? AppColors.success
                              : isFail
                                  ? AppColors.danger
                                  : AppColors.gold700,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 16),
                Text(
                  result.studentName,
                  style: const TextStyle(
                    fontSize: 22,
                    fontWeight: FontWeight.w900,
                    color: Colors.white,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  '${result.examinationName} · ${result.academicYear}',
                  style: const TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w600,
                    color: AppColors.gold300,
                  ),
                ),
                if (result.examinationDate.isNotEmpty) ...[
                  const SizedBox(height: 2),
                  Text(
                    'Exam Date: ${result.examinationDate}',
                    style: const TextStyle(
                      fontSize: 11.5,
                      color: AppColors.navy200,
                    ),
                  ),
                ],
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // Score spotlight bar
                Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: AppColors.navy50,
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(color: AppColors.navy100),
                  ),
                  child: Column(
                    children: [
                      Row(
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                const Text(
                                  'OVERALL SCORE',
                                  style: TextStyle(
                                    fontSize: 10,
                                    fontWeight: FontWeight.w800,
                                    letterSpacing: 1.0,
                                    color: AppColors.textMuted,
                                  ),
                                ),
                                const SizedBox(height: 3),
                                Text(
                                  '${result.totalMarks} / ${result.maximumMarks}',
                                  style: const TextStyle(
                                    fontSize: 20,
                                    fontWeight: FontWeight.w900,
                                    color: AppColors.navy900,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          Column(
                            crossAxisAlignment: CrossAxisAlignment.end,
                            children: [
                              Text(
                                '${result.percentage}%',
                                style: const TextStyle(
                                  fontSize: 22,
                                  fontWeight: FontWeight.w900,
                                  color: AppColors.navy900,
                                ),
                              ),
                              Text(
                                'Grade: ${result.finalGrade}',
                                style: const TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w800,
                                  color: AppColors.gold700,
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                      const SizedBox(height: 10),
                      ClipRRect(
                        borderRadius: BorderRadius.circular(6),
                        child: LinearProgressIndicator(
                          value: pct / 100.0,
                          minHeight: 7,
                          backgroundColor: Colors.white,
                          color: isFail ? AppColors.danger : AppColors.gold400,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),
                GridView.count(
                  crossAxisCount: 2,
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  mainAxisSpacing: 8,
                  crossAxisSpacing: 8,
                  childAspectRatio: 2.55,
                  children: [
                    _SummaryTile('Roll / Serial No.', result.rollNumber),
                    _SummaryTile('Class', classLabel),
                    if (result.serialNumber.isNotEmpty)
                      _SummaryTile('Serial Number', result.serialNumber),
                    _SummaryTile('Final Grade', result.finalGrade),
                  ],
                ),
                const SizedBox(height: 18),
                const Text(
                  'SUBJECT-WISE BREAKDOWN',
                  style: TextStyle(
                    fontSize: 11.5,
                    fontWeight: FontWeight.w800,
                    letterSpacing: 1.2,
                    color: AppColors.textMuted,
                  ),
                ),
                const SizedBox(height: 10),
                if (result.subjects.isEmpty)
                  const Text(
                    'Subject-wise marks are not available for this result.',
                    style: TextStyle(color: AppColors.textMuted),
                  )
                else
                  ...result.subjects.map((s) {
                    final obtained = double.tryParse(s.marksObtained);
                    final max = double.tryParse(s.maxMarks);
                    final ratio = (obtained != null && max != null && max > 0)
                        ? (obtained / max).clamp(0.0, 1.0)
                        : null;

                    return Container(
                      margin: const EdgeInsets.only(bottom: 8),
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: AppColors.background,
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(color: AppColors.borderSoft),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Expanded(
                                child: Text(
                                  s.subject,
                                  style: const TextStyle(
                                    fontSize: 14,
                                    fontWeight: FontWeight.w800,
                                    color: AppColors.navy900,
                                  ),
                                ),
                              ),
                              if (s.grade.isNotEmpty)
                                Container(
                                  margin: const EdgeInsets.only(right: 8),
                                  padding: const EdgeInsets.symmetric(
                                      horizontal: 8, vertical: 3),
                                  decoration: BoxDecoration(
                                    color: AppColors.gold100,
                                    borderRadius: BorderRadius.circular(8),
                                  ),
                                  child: Text(
                                    s.grade,
                                    style: const TextStyle(
                                      fontSize: 11,
                                      fontWeight: FontWeight.w800,
                                      color: AppColors.gold700,
                                    ),
                                  ),
                                ),
                              Text(
                                '${s.marksObtained} / ${s.maxMarks}',
                                style: const TextStyle(
                                  fontSize: 14,
                                  fontWeight: FontWeight.w900,
                                  color: AppColors.navy900,
                                ),
                              ),
                            ],
                          ),
                          if (ratio != null) ...[
                            const SizedBox(height: 8),
                            ClipRRect(
                              borderRadius: BorderRadius.circular(4),
                              child: LinearProgressIndicator(
                                value: ratio,
                                minHeight: 5,
                                backgroundColor: Colors.white,
                                color: AppColors.navy700,
                              ),
                            ),
                          ],
                          if (s.remarks.isNotEmpty) ...[
                            const SizedBox(height: 6),
                            Text(
                              s.remarks,
                              style: const TextStyle(
                                fontSize: 11.5,
                                color: AppColors.textSecondary,
                              ),
                            ),
                          ],
                        ],
                      ),
                    );
                  }),
                const SizedBox(height: 10),
                const Text(
                  'For any discrepancy in the displayed result, please contact the school office.',
                  style: TextStyle(fontSize: 11.5, color: AppColors.textMuted),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _SummaryTile extends StatelessWidget {
  final String label;
  final String value;

  const _SummaryTile(this.label, this.value);

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        color: AppColors.background,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.borderSoft),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Text(
            label.toUpperCase(),
            style: const TextStyle(
              fontSize: 9.5,
              fontWeight: FontWeight.w700,
              letterSpacing: 0.5,
              color: AppColors.textMuted,
            ),
          ),
          const SizedBox(height: 2),
          Text(
            value,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(
              fontSize: 13.5,
              fontWeight: FontWeight.w800,
              color: AppColors.navy900,
            ),
          ),
        ],
      ),
    );
  }
}
