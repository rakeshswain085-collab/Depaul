import '../models/models.dart';

class SchoolConstants {
  SchoolConstants._();

  static const String name = 'De-Paul Senior Secondary School';
  static const String shortName = 'De-Paul School, Asika';
  static const String tagline = '26 Years of Academic Excellence';
  static const String established = '2000';
  static const String affiliation = '1530153';
  static const String schoolCode = '15344';
  static const String board = 'Central Board of Secondary Education';
  static const String address =
      'Rankanath Vihar, College Square, Nuagam, Asika, Ganjam, Odisha – 761111';
  static const String phone = '+91 94387 67946';
  static const String phoneHref = '+919438767946';
  static const String email = 'depaulschoolaska@gmail.com';
  static const String youtube =
      'https://youtube.com/@depaulseniorsecondaryschoolask?si=e3Lfsua5ZbeY9u8N';
  static const String facebook =
      'https://www.facebook.com/depaulschoolaska';
  static const String instagram =
      'https://www.instagram.com/depaulschoolaska?dmpr=Z3c4Y3VnbDg5ZzB3';
  static const String whatsappChannel =
      'https://whatsapp.com/channel/0029VbEIthI5Ui2Yo5Zp0i0P';
  static const String magazine =
      'https://heyzine.com/flip-book/de-paul-school-aska.html';
  static const String inspectionVideo =
      'https://youtube.com/shorts/Oe0hNT0qmbA?feature=shared';

  static String get mapsUrl =>
      'https://www.google.com/maps/search/?api=1&query=${Uri.encodeComponent('De-Paul Senior Secondary School, Rankanath Vihar, College Square, Nuagam, Asika, Ganjam, Odisha 761111')}';

  static const List<Map<String, String>> openingHours = [
    {'days': 'Monday – Friday', 'hours': '9:30 AM – 3:30 PM'},
    {'days': 'Saturday', 'hours': '9:30 AM – 1:30 PM'},
    {'days': 'Sunday', 'hours': 'Closed'},
  ];

  static const List<Map<String, String>> schoolClasses = [
    {'value': 'Pre-Nursery', 'label': 'Pre-Nursery'},
    {'value': 'Nursery', 'label': 'Nursery'},
    {'value': 'LKG', 'label': 'LKG'},
    {'value': 'UKG', 'label': 'UKG'},
    {'value': '1', 'label': 'Class 1'},
    {'value': '2', 'label': 'Class 2'},
    {'value': '3', 'label': 'Class 3'},
    {'value': '4', 'label': 'Class 4'},
    {'value': '5', 'label': 'Class 5'},
    {'value': '6', 'label': 'Class 6'},
    {'value': '7', 'label': 'Class 7'},
    {'value': '8', 'label': 'Class 8'},
    {'value': '9', 'label': 'Class 9'},
    {'value': '10', 'label': 'Class 10'},
    {'value': '11', 'label': 'Class 11'},
    {'value': '12', 'label': 'Class 12'},
  ];

  static const List<String> academicYears = [
    '2026-27',
    '2025-26',
    '2024-25',
    '2023-24',
    '2022-23',
    '2021-22',
  ];

  static const List<Map<String, String>> academics = [
    {
      'icon': '📘',
      'title': 'Primary & Middle School',
      'description':
          'Strong foundations through activity-based learning, language development and core subjects.',
    },
    {
      'icon': '🔬',
      'title': 'Secondary School',
      'description':
          'Focused learning in Science, Mathematics, Languages, Social Science and other school subjects.',
    },
    {
      'icon': '🎓',
      'title': 'Senior Secondary',
      'description':
          'Academic preparation with subject-focused learning and guidance for higher education.',
    },
  ];

  static const List<Map<String, String>> curriculumStages = [
    {
      'stage': 'Pre-Primary & Primary',
      'classes': 'Pre-Nursery – Class V',
      'detail':
          'Play-way and activity-based learning, phonics and language development, number sense, art, rhymes and storytelling.',
    },
    {
      'stage': 'Middle School',
      'classes': 'Class VI – Class VIII',
      'detail':
          'English, Odia / Hindi, Mathematics, Science, Social Science, Computer Literacy, Physical Education and Work Experience.',
    },
    {
      'stage': 'Secondary',
      'classes': 'Class IX – Class X',
      'detail':
          'CBSE prescribed curriculum with continuous assessment, laboratory work, project-based learning and board examination preparation.',
    },
    {
      'stage': 'Senior Secondary',
      'classes': 'Class XI – Class XII',
      'detail':
          'Science stream (Physics, Chemistry, Mathematics, English / Biology / Computer Science).',
    },
  ];

  static const List<Map<String, String>> facilities = [
    {
      'icon': '🔬',
      'title': 'Science Laboratories',
      'description': 'Learning through experiments and practical activities.',
    },
    {
      'icon': '📚',
      'title': 'Library',
      'description': 'A reading and learning space for students.',
    },
    {
      'icon': '💻',
      'title': 'Smart Learning',
      'description': 'Technology-supported classroom learning.',
    },
    {
      'icon': '⚽',
      'title': 'Sports & Games',
      'description': 'Opportunities for physical activity and teamwork.',
    },
    {
      'icon': '🎨',
      'title': 'Creative Activities',
      'description': 'Art, cultural and co-curricular opportunities.',
    },
    {
      'icon': '🚌',
      'title': 'School Transport',
      'description': 'Safe school transport routes for students.',
    },
  ];

  static const List<CampusFacilityItem> starterCampusFacilities = [
    CampusFacilityItem(
      id: 'science-laboratories',
      slug: 'science-laboratories',
      photoCategory: 'Science Laboratories',
      title: 'Science Laboratories',
      description:
          'Separate physics, chemistry and biology work areas where students perform experiments linked to their syllabus.',
      icon: '🔬',
      sortOrder: 0,
    ),
    CampusFacilityItem(
      id: 'library-reading-room',
      slug: 'library-reading-room',
      photoCategory: 'Library & Reading Room',
      title: 'Library & Reading Room',
      description:
          'A calm reading space with story books, reference titles, newspapers and magazines for all age groups.',
      icon: '📚',
      sortOrder: 1,
    ),
    CampusFacilityItem(
      id: 'playground-sports',
      slug: 'playground-sports',
      photoCategory: 'Playground & Sports',
      title: 'Playground & Sports',
      description:
          'Open ground for athletics, football, kabaddi, volleyball and annual sports day competitions.',
      icon: '⚽',
      sortOrder: 2,
    ),
    CampusFacilityItem(
      id: 'auditorium-stage',
      slug: 'auditorium-stage',
      photoCategory: 'Auditorium & Stage',
      title: 'Auditorium & Stage',
      description:
          'A stage and assembly area used for cultural programmes, competitions, celebrations and school functions.',
      icon: '🎭',
      sortOrder: 3,
    ),
  ];

  static const List<Map<String, String>> achievements = [
    {
      'icon': '🏆',
      'title': 'Academic Excellence',
      'description': 'Celebrate student achievements and examination results.',
    },
    {
      'icon': '🥇',
      'title': 'Sports Achievements',
      'description': 'Showcase participation, medals and school-level sports events.',
    },
    {
      'icon': '🌟',
      'title': 'Cultural Activities',
      'description': 'Share performances, celebrations and creative accomplishments.',
    },
    {
      'icon': '🧪',
      'title': 'Science & Innovation',
      'description': 'Highlight exhibitions, models, projects and innovation activities.',
    },
  ];

  static const List<String> studentLifeActivities = [
    'Annual Function & Cultural Evening',
    'Annual Sports Meet',
    'Science Exhibition',
    'Independence Day & Republic Day',
    'Inter-house competitions',
    'Drawing, essay & debate contests',
    "Children's Day celebrations",
    'Educational excursions',
  ];

  static const List<Map<String, String>> leadershipMessages = [
    {
      'role': 'Chairman',
      'name': 'Mr. Ashok Padhy',
      'heading': 'A Message to Our Students and Parents',
      'body':
          'At De-Paul Senior Secondary School, Asika, we believe that education should nurture knowledge, values, discipline and responsibility. We are committed to creating an environment where every student can learn, grow and contribute positively to society.',
    },
    {
      'role': 'Principal',
      'name': 'Ms. Rajani Panda',
      'heading': 'A Message to Our Students and Parents',
      'body':
          'Welcome to De-Paul Senior Secondary School, Asika. We believe that education is a journey of knowledge, character, discipline and discovery. Our school community works together to help every learner develop confidence, responsibility and a spirit of excellence.',
    },
  ];

  static const Map<String, String> admissionInfo = {
    'intro':
        'Admissions at De-Paul Senior Secondary School, Asika are open to students from Pre-Nursery to Senior Secondary levels. Parents may collect registration forms from the school office during the published office hours.',
    'application':
        'Registration forms are issued from the school office. Duly filled forms must be submitted with a copy of the birth certificate, Aadhaar copy, previous progress report and four passport-size photographs.',
    'schedule':
        'Registration opens in February every year. Interaction with students and parents is held in March and the new academic session begins in the first week of April.',
    'documents':
        'Transfer Certificate (for Class II and above), original birth certificate, caste certificate (if applicable) and previous school progress report.',
    'contact':
        'For any admission related enquiry, please call the school office at +91 94387 67946 or write to depaulschoolaska@gmail.com.',
  };

  static const List<String> enquirySubjects = [
    'Admission Enquiry',
    'Admission Procedure',
    'Fee Structure',
    'Required Documents',
    'Class Availability',
    'Age Eligibility',
    'Transfer Certificate',
    'Transport Facility',
    'School Timings',
    'Academic Information',
    'General Enquiry',
    'Other',
  ];

  static const List<Map<String, String>> mandatoryDisclosureRows = [
    {'label': 'Name of the School', 'value': 'De-Paul Senior Secondary School, Asika'},
    {'label': 'Affiliation Number', 'value': '1530153'},
    {'label': 'School Code', 'value': '15344'},
    {'label': 'Board', 'value': 'Central Board of Secondary Education (CBSE)'},
    {'label': 'School Category', 'value': 'Senior Secondary (Co-educational)'},
    {'label': 'Classes Offered', 'value': 'Pre-Nursery to Class XII'},
    {'label': 'Year of Establishment', 'value': '2000'},
    {'label': 'Address', 'value': address},
    {'label': 'District / State', 'value': 'Ganjam, Odisha – 761111'},
    {'label': 'Principal', 'value': 'Ms. Rajani Panda'},
    {'label': 'Chairman', 'value': 'Mr. Ashok Padhy'},
    {'label': 'School Email', 'value': email},
    {'label': 'School Telephone', 'value': phone},
    {'label': 'Nature of the School', 'value': 'Private, Unaided'},
    {'label': 'Type of Management', 'value': 'Society / Trust managed'},
  ];

  static const List<Map<String, String>> infrastructureRows = [
    {'label': 'Total Campus Area', 'value': '8,305 sq. mtr.'},
    {'label': 'Number of Classrooms', 'value': '19'},
    {'label': 'Classroom Size', 'value': '60.47 sq. mtr.'},
    {'label': 'Composite Science Laboratory', 'value': '1 — 87.79 sq. mtr.'},
    {'label': 'Computer Laboratory', 'value': '1 — 60.47 sq. mtr.'},
    {'label': 'Mathematics Laboratory', 'value': '1 — 46.82 sq. mtr.'},
    {'label': 'Internet Facility', 'value': 'Yes'},
    {'label': "Girls' Toilets", 'value': '12'},
    {'label': "Boys' Toilets", 'value': '08'},
  ];
}
