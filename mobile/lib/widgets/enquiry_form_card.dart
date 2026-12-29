import 'package:flutter/material.dart';

import '../config/school_data.dart';
import '../services/api_service.dart';
import '../theme/app_theme.dart';
import 'common_widgets.dart';

class EnquiryFormCard extends StatefulWidget {
  final ApiService api;

  const EnquiryFormCard({super.key, required this.api});

  @override
  State<EnquiryFormCard> createState() => _EnquiryFormCardState();
}

class _EnquiryFormCardState extends State<EnquiryFormCard> {
  final _formKey = GlobalKey<FormState>();
  final _nameCtrl = TextEditingController();
  final _phoneCtrl = TextEditingController();
  final _emailCtrl = TextEditingController();
  final _otherSubjectCtrl = TextEditingController();
  final _messageCtrl = TextEditingController();

  String _selectedSubject = SchoolConstants.enquirySubjects.first;
  bool _submitting = false;
  String? _error;
  String? _success;

  @override
  void dispose() {
    _nameCtrl.dispose();
    _phoneCtrl.dispose();
    _emailCtrl.dispose();
    _otherSubjectCtrl.dispose();
    _messageCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    final subject = _selectedSubject == 'Other'
        ? _otherSubjectCtrl.text.trim()
        : _selectedSubject;
    if (subject.isEmpty) {
      setState(() {
        _error = 'Please specify the enquiry subject.';
        _success = null;
      });
      return;
    }

    setState(() {
      _submitting = true;
      _error = null;
      _success = null;
    });

    try {
      await widget.api.submitEnquiry(
        name: _nameCtrl.text,
        phone: _phoneCtrl.text,
        email: _emailCtrl.text,
        subject: subject,
        message: _messageCtrl.text,
      );
      _formKey.currentState?.reset();
      _nameCtrl.clear();
      _phoneCtrl.clear();
      _emailCtrl.clear();
      _otherSubjectCtrl.clear();
      _messageCtrl.clear();
      setState(() {
        _selectedSubject = SchoolConstants.enquirySubjects.first;
        _success =
            'Thank you! Your enquiry has been submitted successfully. The school office will contact you.';
      });
    } catch (err) {
      setState(() {
        _error = err.toString();
      });
    } finally {
      if (mounted) {
        setState(() => _submitting = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: AppColors.border),
        boxShadow: AppShadows.card,
      ),
      child: Form(
        key: _formKey,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Admission Enquiry Form',
              style: TextStyle(
                fontSize: 18,
                fontWeight: FontWeight.w800,
                color: AppColors.navy800,
              ),
            ),
            const SizedBox(height: 4),
            const Text(
              'Complete the form below and the school office will receive your enquiry.',
              style: TextStyle(
                fontSize: 13,
                color: AppColors.textSecondary,
              ),
            ),
            const SizedBox(height: 16),
            TextFormField(
              controller: _nameCtrl,
              textInputAction: TextInputAction.next,
              decoration: const InputDecoration(labelText: 'Full Name *'),
              validator: (val) {
                if (val == null || val.trim().isEmpty) {
                  return 'Enter your full name';
                }
                return null;
              },
            ),
            const SizedBox(height: 12),
            TextFormField(
              controller: _phoneCtrl,
              keyboardType: TextInputType.phone,
              textInputAction: TextInputAction.next,
              decoration: const InputDecoration(labelText: 'Phone Number *'),
              validator: (val) {
                final digits = (val ?? '').replaceAll(RegExp(r'\D'), '');
                if (digits.length < 7 || digits.length > 15) {
                  return 'Enter a valid phone number';
                }
                return null;
              },
            ),
            const SizedBox(height: 12),
            TextFormField(
              controller: _emailCtrl,
              keyboardType: TextInputType.emailAddress,
              textInputAction: TextInputAction.next,
              decoration: const InputDecoration(labelText: 'Email (Optional)'),
              validator: (val) {
                final trimmed = (val ?? '').trim();
                if (trimmed.isNotEmpty &&
                    !RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(trimmed)) {
                  return 'Enter a valid email address';
                }
                return null;
              },
            ),
            const SizedBox(height: 12),
            DropdownButtonFormField<String>(
              initialValue: _selectedSubject,
              isExpanded: true,
              decoration: const InputDecoration(labelText: 'Subject *'),
              items: SchoolConstants.enquirySubjects
                  .map((s) => DropdownMenuItem(value: s, child: Text(s)))
                  .toList(),
              onChanged: (val) {
                if (val != null) {
                  setState(() => _selectedSubject = val);
                }
              },
            ),
            if (_selectedSubject == 'Other') ...[
              const SizedBox(height: 12),
              TextFormField(
                controller: _otherSubjectCtrl,
                decoration:
                    const InputDecoration(labelText: 'Specify Subject *'),
              ),
            ],
            const SizedBox(height: 12),
            TextFormField(
              controller: _messageCtrl,
              maxLines: 4,
              maxLength: 1000,
              decoration: const InputDecoration(
                labelText: 'Message *',
                hintText: 'Write your enquiry here...',
                alignLabelWithHint: true,
              ),
              validator: (val) {
                if (val == null || val.trim().isEmpty) {
                  return 'Enter an enquiry message';
                }
                return null;
              },
            ),
            if (_error != null) ...[
              const SizedBox(height: 10),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: Colors.red.shade50,
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: Colors.red.shade200),
                ),
                child: Text(
                  _error!,
                  style: TextStyle(color: Colors.red.shade800, fontSize: 13),
                ),
              ),
            ],
            if (_success != null) ...[
              const SizedBox(height: 10),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: Colors.green.shade50,
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: Colors.green.shade200),
                ),
                child: Text(
                  _success!,
                  style: TextStyle(
                    color: Colors.green.shade900,
                    fontSize: 13,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
            ],
            const SizedBox(height: 14),
            SizedBox(
              width: double.infinity,
              child: ElevatedButton(
                onPressed: _submitting ? null : _submit,
                child: _submitting
                    ? const SizedBox(
                        width: 20,
                        height: 20,
                        child: CircularProgressIndicator(
                          strokeWidth: 2.2,
                          color: Colors.white,
                        ),
                      )
                    : const Text('SUBMIT ENQUIRY'),
              ),
            ),
            const SizedBox(height: 10),
            InkWell(
              onTap: () =>
                  openExternalUrl(context, 'tel:${SchoolConstants.phoneHref}'),
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 4),
                child: Text(
                  'Prefer to call? Contact office: ${SchoolConstants.phone}',
                  style: const TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w600,
                    color: AppColors.navy600,
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
