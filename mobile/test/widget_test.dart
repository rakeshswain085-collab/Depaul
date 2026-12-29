import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:depaul_school/main.dart';
import 'package:depaul_school/services/api_service.dart';

void main() {
  testWidgets('De-Paul School app renders home and tabs',
      (WidgetTester tester) async {
    SharedPreferences.setMockInitialValues({});
    final api = ApiService();
    await api.init(autoDetect: false);

    await tester.pumpWidget(DePaulSchoolApp(api: api, showSplash: false));
    await tester.pump(const Duration(milliseconds: 100));

    expect(find.text('De-Paul School, Asika'), findsOneWidget);
    expect(find.text('CBSE Affiliation No. 1530153'), findsOneWidget);
    expect(find.text('Home'), findsOneWidget);
    expect(find.text('Results'), findsOneWidget);
    expect(find.text('Admission'), findsOneWidget);

    await tester.tap(find.byIcon(Icons.assignment_outlined));
    await tester.pump();
    expect(find.text('Examination Results'), findsOneWidget);

    await tester.tap(find.byIcon(Icons.school_outlined));
    await tester.pump();
    expect(find.text('Admission Information'), findsOneWidget);
  });

  testWidgets('Splash screen displays logo and transitions to Home',
      (WidgetTester tester) async {
    SharedPreferences.setMockInitialValues({'depaul_api_base_url': 'http://127.0.0.1:3000'});
    final api = ApiService();

    await tester.pumpWidget(DePaulSchoolApp(api: api));
    expect(find.text('DE-PAUL SENIOR\nSECONDARY SCHOOL'), findsOneWidget);
    expect(find.byType(Image), findsWidgets);

    await tester.pump(const Duration(milliseconds: 1500));
    await tester.pump(const Duration(milliseconds: 500));

    expect(find.text('De-Paul School, Asika'), findsOneWidget);
  });
}
