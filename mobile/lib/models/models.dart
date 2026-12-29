class NoticeItem {
  final String id;
  final String title;
  final String description;
  final String date;
  final String pdfUrl;
  final bool published;
  final bool isLatest;

  const NoticeItem({
    required this.id,
    required this.title,
    required this.description,
    required this.date,
    this.pdfUrl = '',
    this.published = true,
    this.isLatest = false,
  });

  factory NoticeItem.fromJson(Map<String, dynamic> json) {
    return NoticeItem(
      id: (json['_id'] ?? json['id'] ?? '').toString(),
      title: (json['title'] ?? '').toString(),
      description: (json['description'] ?? '').toString(),
      date: (json['date'] ?? '').toString(),
      pdfUrl: (json['pdfUrl'] ?? '').toString(),
      published: json['published'] != false,
      isLatest: json['isLatest'] == true,
    );
  }
}

class SchoolEventItem {
  final String id;
  final String title;
  final String description;
  final String eventDate;
  final String venue;
  final String imageUrl;
  final String status;
  final bool published;

  const SchoolEventItem({
    required this.id,
    required this.title,
    required this.description,
    required this.eventDate,
    required this.venue,
    this.imageUrl = '',
    this.status = 'Upcoming',
    this.published = true,
  });

  factory SchoolEventItem.fromJson(Map<String, dynamic> json) {
    return SchoolEventItem(
      id: (json['_id'] ?? json['id'] ?? '').toString(),
      title: (json['title'] ?? '').toString(),
      description: (json['description'] ?? '').toString(),
      eventDate: (json['eventDate'] ?? '').toString(),
      venue: (json['venue'] ?? '').toString(),
      imageUrl: (json['imageUrl'] ?? '').toString(),
      status: (json['status'] ?? 'Upcoming').toString(),
      published: json['published'] != false,
    );
  }
}

class GalleryPhotoItem {
  final String id;
  final String title;
  final String category;
  final int year;
  final String imageUrl;
  final String caption;

  const GalleryPhotoItem({
    required this.id,
    required this.title,
    required this.category,
    required this.year,
    required this.imageUrl,
    this.caption = '',
  });

  factory GalleryPhotoItem.fromJson(Map<String, dynamic> json) {
    return GalleryPhotoItem(
      id: (json['id'] ?? json['_id'] ?? '').toString(),
      title: (json['title'] ?? '').toString(),
      category: (json['category'] ?? 'School Memories').toString(),
      year: int.tryParse((json['year'] ?? '').toString()) ?? DateTime.now().year,
      imageUrl: (json['imageUrl'] ?? '').toString(),
      caption: (json['caption'] ?? '').toString(),
    );
  }
}

class StaffMember {
  final String id;
  final String name;
  final String designation;
  final String subject;
  final String category;
  final String photoUrl;
  final int sortOrder;

  const StaffMember({
    required this.id,
    required this.name,
    required this.designation,
    this.subject = '',
    required this.category,
    this.photoUrl = '',
    this.sortOrder = 0,
  });

  factory StaffMember.fromJson(Map<String, dynamic> json) {
    return StaffMember(
      id: (json['_id'] ?? json['id'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      designation: (json['designation'] ?? '').toString(),
      subject: (json['subject'] ?? '').toString(),
      category: (json['category'] ?? '').toString(),
      photoUrl: (json['photoUrl'] ?? '').toString(),
      sortOrder: int.tryParse((json['sortOrder'] ?? 0).toString()) ?? 0,
    );
  }
}

class BookItem {
  final String id;
  final String title;
  final String author;
  final String subject;
  final String className;
  final String publisher;
  final String academicYear;
  final double? price;

  const BookItem({
    required this.id,
    required this.title,
    this.author = '',
    required this.subject,
    required this.className,
    required this.publisher,
    required this.academicYear,
    this.price,
  });

  factory BookItem.fromJson(Map<String, dynamic> json) {
    final rawPrice = json['price'];
    return BookItem(
      id: (json['id'] ?? '').toString(),
      title: (json['title'] ?? '').toString(),
      author: (json['author'] ?? '').toString(),
      subject: (json['subject'] ?? '').toString(),
      className: (json['className'] ?? '').toString(),
      publisher: (json['publisher'] ?? '').toString(),
      academicYear: (json['academicYear'] ?? '2026-27').toString(),
      price: rawPrice == null ? null : double.tryParse(rawPrice.toString()),
    );
  }
}

class CampusFacilityItem {
  final String id;
  final String slug;
  final String photoCategory;
  final String title;
  final String description;
  final String icon;
  final int sortOrder;

  const CampusFacilityItem({
    required this.id,
    required this.slug,
    required this.photoCategory,
    required this.title,
    required this.description,
    required this.icon,
    required this.sortOrder,
  });

  factory CampusFacilityItem.fromJson(Map<String, dynamic> json) {
    return CampusFacilityItem(
      id: (json['id'] ?? '').toString(),
      slug: (json['slug'] ?? '').toString(),
      photoCategory: (json['photoCategory'] ?? '').toString(),
      title: (json['title'] ?? '').toString(),
      description: (json['description'] ?? '').toString(),
      icon: (json['icon'] ?? '🏫').toString(),
      sortOrder: int.tryParse((json['sortOrder'] ?? 0).toString()) ?? 0,
    );
  }
}

class ExaminationOption {
  final String examinationName;
  final String examinationKey;

  const ExaminationOption({
    required this.examinationName,
    required this.examinationKey,
  });

  String get value => examinationKey.isNotEmpty ? examinationKey : examinationName;

  factory ExaminationOption.fromJson(Map<String, dynamic> json) {
    return ExaminationOption(
      examinationName: (json['examinationName'] ?? '').toString(),
      examinationKey: (json['examinationKey'] ?? '').toString(),
    );
  }
}

class SubjectResult {
  final String subject;
  final String maxMarks;
  final String marksObtained;
  final String grade;
  final String remarks;

  const SubjectResult({
    required this.subject,
    required this.maxMarks,
    required this.marksObtained,
    this.grade = '',
    this.remarks = '',
  });

  factory SubjectResult.fromJson(Map<String, dynamic> json) {
    return SubjectResult(
      subject: (json['subject'] ?? '').toString(),
      maxMarks: _displayVal(json['maxMarks']),
      marksObtained: _displayVal(json['marksObtained']),
      grade: (json['grade'] ?? '').toString(),
      remarks: (json['remarks'] ?? '').toString(),
    );
  }

  static String _displayVal(dynamic value) {
    if (value == null || value.toString().isEmpty) return '—';
    return value.toString();
  }
}

class ExamResult {
  final String academicYear;
  final String className;
  final String examinationName;
  final String examinationDate;
  final String serialNumber;
  final String rollNumber;
  final String studentName;
  final List<SubjectResult> subjects;
  final String totalMarks;
  final String maximumMarks;
  final String percentage;
  final String finalGrade;
  final String resultStatus;

  const ExamResult({
    required this.academicYear,
    required this.className,
    required this.examinationName,
    this.examinationDate = '',
    this.serialNumber = '',
    required this.rollNumber,
    required this.studentName,
    required this.subjects,
    required this.totalMarks,
    required this.maximumMarks,
    required this.percentage,
    required this.finalGrade,
    required this.resultStatus,
  });

  factory ExamResult.fromJson(Map<String, dynamic> json) {
    final rawSubjects = json['subjects'] as List<dynamic>? ?? [];
    final rawGrade = json['finalGrade'] ?? json['automaticGrade'] ?? '—';
    return ExamResult(
      academicYear: (json['academicYear'] ?? '').toString(),
      className: (json['className'] ?? '').toString(),
      examinationName: (json['examinationName'] ?? '').toString(),
      examinationDate: (json['examinationDate'] ?? '').toString(),
      serialNumber: (json['serialNumber'] ?? '').toString(),
      rollNumber: (json['rollNumber'] ?? '').toString(),
      studentName: (json['studentName'] ?? '').toString(),
      subjects: rawSubjects
          .whereType<Map<String, dynamic>>()
          .map(SubjectResult.fromJson)
          .toList(),
      totalMarks: SubjectResult._displayVal(json['totalMarks']),
      maximumMarks: SubjectResult._displayVal(json['maximumMarks']),
      percentage: SubjectResult._displayVal(json['percentage']),
      finalGrade: rawGrade.toString().isEmpty ? '—' : rawGrade.toString(),
      resultStatus: (json['resultStatus'] ?? 'Published').toString(),
    );
  }
}

class DisclosureDocument {
  final String id;
  final String title;
  final String category;
  final String description;
  final String academicYear;
  final String fileName;
  final String fileUrl;

  const DisclosureDocument({
    required this.id,
    required this.title,
    required this.category,
    this.description = '',
    this.academicYear = '',
    this.fileName = '',
    required this.fileUrl,
  });

  factory DisclosureDocument.fromJson(Map<String, dynamic> json) {
    return DisclosureDocument(
      id: (json['id'] ?? '').toString(),
      title: (json['title'] ?? '').toString(),
      category: (json['category'] ?? '').toString(),
      description: (json['description'] ?? '').toString(),
      academicYear: (json['academicYear'] ?? '').toString(),
      fileName: (json['fileName'] ?? '').toString(),
      fileUrl: (json['fileUrl'] ?? '').toString(),
    );
  }
}

class BoardExamResult {
  final String year;
  final String className;
  final int registeredStudents;
  final int passedStudents;
  final int compartmentStudents;

  const BoardExamResult({
    required this.year,
    required this.className,
    required this.registeredStudents,
    required this.passedStudents,
    required this.compartmentStudents,
  });

  double get passPercentage =>
      registeredStudents > 0 ? (passedStudents / registeredStudents) * 100 : 0;

  factory BoardExamResult.fromJson(Map<String, dynamic> json) {
    return BoardExamResult(
      year: (json['year'] ?? '').toString(),
      className: (json['className'] ?? '').toString(),
      registeredStudents:
          int.tryParse((json['registeredStudents'] ?? 0).toString()) ?? 0,
      passedStudents:
          int.tryParse((json['passedStudents'] ?? 0).toString()) ?? 0,
      compartmentStudents:
          int.tryParse((json['compartmentStudents'] ?? 0).toString()) ?? 0,
    );
  }
}

class EnquiryItem {
  final String id;
  final String name;
  final String phone;
  final String email;
  final String subject;
  final String message;
  final String status;
  final String createdAt;

  const EnquiryItem({
    required this.id,
    required this.name,
    required this.phone,
    this.email = '',
    required this.subject,
    required this.message,
    required this.status,
    required this.createdAt,
  });

  factory EnquiryItem.fromJson(Map<String, dynamic> json) {
    return EnquiryItem(
      id: (json['id'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      phone: (json['phone'] ?? '').toString(),
      email: (json['email'] ?? '').toString(),
      subject: (json['subject'] ?? '').toString(),
      message: (json['message'] ?? '').toString(),
      status: (json['status'] ?? 'new').toString(),
      createdAt: (json['createdAt'] ?? '').toString(),
    );
  }
}
