import 'package:flutter/material.dart';

import '../config/school_data.dart';
import '../models/models.dart';
import '../services/api_service.dart';
import '../theme/app_theme.dart';
import '../widgets/common_widgets.dart';
import '../widgets/enquiry_form_card.dart';

IconData _iconForTitle(String title) {
  final lower = title.toLowerCase();
  if (lower.contains('science') || lower.contains('lab')) {
    return Icons.science_rounded;
  }
  if (lower.contains('library') || lower.contains('reading')) {
    return Icons.local_library_rounded;
  }
  if (lower.contains('smart') || lower.contains('computer')) {
    return Icons.computer_rounded;
  }
  if (lower.contains('sport') || lower.contains('playground')) {
    return Icons.sports_soccer_rounded;
  }
  if (lower.contains('creative') ||
      lower.contains('cultural') ||
      lower.contains('auditorium')) {
    return Icons.theater_comedy_rounded;
  }
  if (lower.contains('transport')) return Icons.directions_bus_rounded;
  if (lower.contains('primary')) return Icons.menu_book_rounded;
  if (lower.contains('secondary') && !lower.contains('senior')) {
    return Icons.biotech_rounded;
  }
  if (lower.contains('senior')) return Icons.school_rounded;
  if (lower.contains('academic')) return Icons.workspace_premium_rounded;
  return Icons.star_rounded;
}

// -----------------------------------------------------------------------------
// 1. ABOUT US
// -----------------------------------------------------------------------------

class AboutScreen extends StatelessWidget {
  const AboutScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('About Us')),
      body: ListView(
        padding: EdgeInsets.zero,
        children: [
          const PageBanner(
            eyebrow: 'Our Story',
            title: 'About the School',
            subtitle:
                'De-Paul Senior Secondary School, Asika has been serving the educational needs of the region for more than two decades.',
          ),
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const SectionHeader(
                  eyebrow: 'Welcome',
                  title: 'A place to learn and grow',
                  description:
                      'De-Paul Senior Secondary School was established in 2000 at Rankanath Vihar, College Square, Nuagam in Asika, Ganjam. The school is affiliated to the Central Board of Secondary Education, New Delhi with affiliation number 1530153.',
                ),
                const SizedBox(height: 12),
                const Text(
                  'From its earliest days the school has focused on giving children of Asika and the surrounding villages a disciplined, value-based education. Alongside academics, students take part in sports, cultural programmes, science exhibitions, debates and community activities.',
                  style: TextStyle(
                    fontSize: 13.5,
                    height: 1.55,
                    color: AppColors.textSecondary,
                  ),
                ),
                const SizedBox(height: 18),
                GridView.count(
                  crossAxisCount: 2,
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  mainAxisSpacing: 10,
                  crossAxisSpacing: 10,
                  childAspectRatio: 1.65,
                  children: const [
                    _QuickFact(
                      Icons.location_on_rounded,
                      'Location',
                      'Asika, Ganjam, Odisha',
                    ),
                    _QuickFact(
                      Icons.school_rounded,
                      'Board',
                      'CBSE, New Delhi',
                    ),
                    _QuickFact(
                      Icons.verified_rounded,
                      'Affiliation No.',
                      SchoolConstants.affiliation,
                    ),
                    _QuickFact(
                      Icons.account_balance_rounded,
                      'Classes',
                      'Pre-Nursery – XII',
                    ),
                  ],
                ),
                const SizedBox(height: 20),
                Container(
                  padding: const EdgeInsets.all(20),
                  decoration: BoxDecoration(
                    gradient: const LinearGradient(
                      colors: [AppColors.navy950, AppColors.navy800],
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                    ),
                    borderRadius: BorderRadius.circular(20),
                    boxShadow: AppShadows.elevated,
                  ),
                  child: const Column(
                    children: [
                      _VisionBlock(
                        icon: Icons.visibility_rounded,
                        title: 'Our Vision',
                        body:
                            'To be a school where every child is known, valued and guided towards a purposeful life of learning and service.',
                      ),
                      Divider(color: AppColors.navy700, height: 28),
                      _VisionBlock(
                        icon: Icons.flag_rounded,
                        title: 'Our Mission',
                        body:
                            'To deliver quality CBSE education through committed teaching, disciplined routines, co-curricular opportunity and constant encouragement.',
                      ),
                      Divider(color: AppColors.navy700, height: 28),
                      _VisionBlock(
                        icon: Icons.favorite_rounded,
                        title: 'Our Values',
                        body:
                            'Respect, honesty, responsibility, compassion and hard work — the values that shape daily life in our school.',
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _QuickFact extends StatelessWidget {
  final IconData icon;
  final String label;
  final String value;

  const _QuickFact(this.icon, this.label, this.value);

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.border),
        boxShadow: AppShadows.card,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Row(
            children: [
              Icon(icon, size: 16, color: AppColors.gold700),
              const SizedBox(width: 6),
              Text(
                label.toUpperCase(),
                style: const TextStyle(
                  fontSize: 10,
                  fontWeight: FontWeight.w800,
                  color: AppColors.gold700,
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
              fontSize: 13,
              fontWeight: FontWeight.w800,
              color: AppColors.navy900,
            ),
          ),
        ],
      ),
    );
  }
}

class _VisionBlock extends StatelessWidget {
  final IconData icon;
  final String title;
  final String body;

  const _VisionBlock({
    required this.icon,
    required this.title,
    required this.body,
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Container(
          width: 36,
          height: 36,
          decoration: BoxDecoration(
            color: AppColors.gold400.withValues(alpha: 0.16),
            borderRadius: BorderRadius.circular(10),
          ),
          child: Icon(icon, color: AppColors.gold300, size: 19),
        ),
        const SizedBox(width: 14),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                title,
                style: const TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                  color: AppColors.gold300,
                ),
              ),
              const SizedBox(height: 5),
              Text(
                body,
                style: const TextStyle(
                  fontSize: 13.5,
                  height: 1.5,
                  color: AppColors.navy100,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

// -----------------------------------------------------------------------------
// 2. ACADEMICS
// -----------------------------------------------------------------------------

class AcademicsScreen extends StatelessWidget {
  const AcademicsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    const teachingPoints = [
      'Continuous assessment through class tests and term examinations',
      'Remedial support for students who need extra help',
      'Laboratory practicals for Science from the middle school onwards',
      'Smart classroom support for difficult topics',
      'Career and higher-education guidance for senior secondary students',
    ];

    return Scaffold(
      appBar: AppBar(title: const Text('Academics')),
      body: ListView(
        padding: EdgeInsets.zero,
        children: [
          const PageBanner(
            eyebrow: 'Academics',
            title: 'Academic Programmes',
            subtitle:
                'A structured CBSE curriculum delivered by qualified teachers from the foundational years to Class XII.',
          ),
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                ...SchoolConstants.academics.map(
                  (item) => Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: InfoGridCard(
                      icon: _iconForTitle(item['title']!),
                      title: item['title']!,
                      description: item['description']!,
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                const SectionHeader(
                  eyebrow: 'Learning Pathway',
                  title: 'Curriculum Overview',
                ),
                const SizedBox(height: 12),
                ...SchoolConstants.curriculumStages.map(
                  (stage) => Container(
                    margin: const EdgeInsets.only(bottom: 10),
                    padding: const EdgeInsets.all(16),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(color: AppColors.border),
                      boxShadow: AppShadows.card,
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Expanded(
                              child: Text(
                                stage['stage']!,
                                style: const TextStyle(
                                  fontSize: 15.5,
                                  fontWeight: FontWeight.w800,
                                  color: AppColors.navy900,
                                ),
                              ),
                            ),
                            Container(
                              padding: const EdgeInsets.symmetric(
                                  horizontal: 10, vertical: 4),
                              decoration: BoxDecoration(
                                color: AppColors.gold50,
                                borderRadius: BorderRadius.circular(20),
                              ),
                              child: Text(
                                stage['classes']!,
                                style: const TextStyle(
                                  fontSize: 11.5,
                                  fontWeight: FontWeight.w700,
                                  color: AppColors.gold700,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Text(
                          stage['detail']!,
                          style: const TextStyle(
                            fontSize: 13.5,
                            height: 1.5,
                            color: AppColors.textSecondary,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                Container(
                  padding: const EdgeInsets.all(18),
                  decoration: BoxDecoration(
                    gradient: const LinearGradient(
                      colors: [AppColors.navy950, AppColors.navy800],
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                    ),
                    borderRadius: BorderRadius.circular(20),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const SectionHeader(
                        eyebrow: 'Teaching & Learning',
                        title: 'How We Teach',
                        description:
                            'Lessons combine explanation, practice and application so concepts are understood deeply.',
                        dark: true,
                      ),
                      const SizedBox(height: 14),
                      ...teachingPoints.map(
                        (point) => Padding(
                          padding: const EdgeInsets.only(bottom: 10),
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Icon(Icons.check_circle_rounded,
                                  color: AppColors.gold300, size: 18),
                              const SizedBox(width: 10),
                              Expanded(
                                child: Text(
                                  point,
                                  style: const TextStyle(
                                    fontSize: 13.5,
                                    height: 1.45,
                                    color: AppColors.navy100,
                                  ),
                                ),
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
          ),
        ],
      ),
    );
  }
}

// -----------------------------------------------------------------------------
// 3. FACILITIES
// -----------------------------------------------------------------------------

class FacilitiesScreen extends StatelessWidget {
  const FacilitiesScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Campus & Facilities')),
      body: ListView(
        padding: EdgeInsets.zero,
        children: [
          const PageBanner(
            eyebrow: 'Facilities',
            title: 'Campus & Facilities',
            subtitle:
                'The school campus at Rankanath Vihar offers the spaces and resources children need for a complete school day.',
          ),
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const SectionHeader(
                  eyebrow: 'A Look Around',
                  title: 'Inside the Campus',
                  description:
                      'Explore the spaces that support our students’ learning and development.',
                ),
                const SizedBox(height: 14),
                ...SchoolConstants.starterCampusFacilities.map(
                  (f) => Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: InfoGridCard(
                      icon: _iconForTitle(f.title),
                      title: f.title,
                      description: f.description,
                    ),
                  ),
                ),
                const SizedBox(height: 16),
                const SectionHeader(
                  eyebrow: 'Campus',
                  title: 'What We Provide',
                ),
                const SizedBox(height: 12),
                ...SchoolConstants.facilities.map(
                  (f) => Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: InfoGridCard(
                      icon: _iconForTitle(f['title']!),
                      accentColor: AppColors.gold700,
                      title: f['title']!,
                      description: f['description']!,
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
}

// -----------------------------------------------------------------------------
// 4. ACHIEVEMENTS
// -----------------------------------------------------------------------------

class AchievementsScreen extends StatelessWidget {
  const AchievementsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Achievements & Activities')),
      body: ListView(
        padding: EdgeInsets.zero,
        children: [
          const PageBanner(
            eyebrow: 'Achievements',
            title: 'Achievements & Activities',
            subtitle:
                'Our students bring the same enthusiasm to the stage, the field and the laboratory as they do to the classroom.',
          ),
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                ...SchoolConstants.achievements.map(
                  (a) => Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: InfoGridCard(
                      icon: _iconForTitle(a['title']!),
                      accentColor: AppColors.gold600,
                      title: a['title']!,
                      description: a['description']!,
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                Container(
                  padding: const EdgeInsets.all(18),
                  decoration: BoxDecoration(
                    gradient: const LinearGradient(
                      colors: [AppColors.navy950, AppColors.navy800],
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                    ),
                    borderRadius: BorderRadius.circular(20),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const SectionHeader(
                        eyebrow: 'Student Life',
                        title: 'Beyond the Classroom',
                        description:
                            'School activities encourage students to participate, develop confidence and discover their talents.',
                        dark: true,
                      ),
                      const SizedBox(height: 14),
                      ...SchoolConstants.studentLifeActivities.map(
                        (act) => Container(
                          width: double.infinity,
                          margin: const EdgeInsets.only(bottom: 8),
                          padding: const EdgeInsets.symmetric(
                              horizontal: 14, vertical: 11),
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.06),
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(
                              color: Colors.white.withValues(alpha: 0.12),
                            ),
                          ),
                          child: Row(
                            children: [
                              const Icon(Icons.star_rounded,
                                  size: 16, color: AppColors.gold300),
                              const SizedBox(width: 10),
                              Expanded(
                                child: Text(
                                  act,
                                  style: const TextStyle(
                                    color: Colors.white,
                                    fontSize: 13.5,
                                    fontWeight: FontWeight.w500,
                                  ),
                                ),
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
          ),
        ],
      ),
    );
  }
}

// -----------------------------------------------------------------------------
// 5. GALLERY
// -----------------------------------------------------------------------------

class GalleryScreen extends StatefulWidget {
  final ApiService api;

  const GalleryScreen({super.key, required this.api});

  @override
  State<GalleryScreen> createState() => _GalleryScreenState();
}

class _GalleryScreenState extends State<GalleryScreen> {
  bool _loading = true;
  List<GalleryPhotoItem> _photos = [];
  String? _warning;
  String _selectedCategory = 'All';

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    final res = await widget.api.fetchGallery();
    if (!mounted) return;
    setState(() {
      _photos = res.data;
      _warning = res.isLive ? null : res.warning;
      _loading = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    final categories = <String>{
      'All',
      ..._photos.map((p) => p.category),
    }.toList();

    final filtered = _selectedCategory == 'All'
        ? _photos
        : _photos.where((p) => p.category == _selectedCategory).toList();

    return Scaffold(
      appBar: AppBar(title: const Text('Photo Gallery')),
      body: RefreshIndicator(
        onRefresh: _load,
        child: ListView(
          padding: EdgeInsets.zero,
          children: [
            const PageBanner(
              eyebrow: 'School Memories',
              title: 'Photo Gallery',
              subtitle:
                  'Explore moments from our campus, celebrations, classroom activities and school events.',
            ),
            Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (_warning != null)
                    StatusBanner(
                      message: _warning!,
                      onConfigure: _load,
                    ),
                  if (_loading)
                    const Padding(
                      padding: EdgeInsets.symmetric(vertical: 48),
                      child: Center(child: CircularProgressIndicator()),
                    )
                  else if (_photos.isEmpty)
                    const Padding(
                      padding: EdgeInsets.symmetric(vertical: 40),
                      child: Center(
                        child: Text(
                          'No gallery photos available right now.',
                          style: TextStyle(color: AppColors.textMuted),
                        ),
                      ),
                    )
                  else ...[
                    SingleChildScrollView(
                      scrollDirection: Axis.horizontal,
                      child: Row(
                        children: categories.map((cat) {
                          final selected = cat == _selectedCategory;
                          return Padding(
                            padding: const EdgeInsets.only(right: 8),
                            child: ChoiceChip(
                              label: Text(cat),
                              selected: selected,
                              selectedColor: AppColors.navy900,
                              backgroundColor: Colors.white,
                              side: BorderSide(
                                color: selected
                                    ? AppColors.navy900
                                    : AppColors.border,
                              ),
                              labelStyle: TextStyle(
                                color:
                                    selected ? Colors.white : AppColors.navy800,
                                fontWeight: FontWeight.w700,
                              ),
                              onSelected: (_) =>
                                  setState(() => _selectedCategory = cat),
                            ),
                          );
                        }).toList(),
                      ),
                    ),
                    const SizedBox(height: 14),
                    GridView.builder(
                      shrinkWrap: true,
                      physics: const NeverScrollableScrollPhysics(),
                      itemCount: filtered.length,
                      gridDelegate:
                          const SliverGridDelegateWithFixedCrossAxisCount(
                        crossAxisCount: 2,
                        crossAxisSpacing: 10,
                        mainAxisSpacing: 10,
                        childAspectRatio: 0.92,
                      ),
                      itemBuilder: (ctx, index) {
                        final item = filtered[index];
                        final imgUrl = widget.api.resolveUrl(item.imageUrl);
                        return GestureDetector(
                          onTap: () => showGalleryLightbox(
                            context,
                            photo: item,
                            imageUrl: imgUrl,
                          ),
                          child: Container(
                            clipBehavior: Clip.antiAlias,
                            decoration: BoxDecoration(
                              color: Colors.white,
                              borderRadius: BorderRadius.circular(16),
                              border: Border.all(color: AppColors.border),
                              boxShadow: AppShadows.card,
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                Expanded(
                                  child: SchoolNetworkImage(
                                    imageUrl: imgUrl,
                                    fit: BoxFit.cover,
                                  ),
                                ),
                                Padding(
                                  padding: const EdgeInsets.all(9),
                                  child: Text(
                                    item.title.isNotEmpty
                                        ? item.title
                                        : item.category,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontSize: 12,
                                      fontWeight: FontWeight.w700,
                                      color: AppColors.navy900,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        );
                      },
                    ),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

// -----------------------------------------------------------------------------
// 6. BOOK LIST
// -----------------------------------------------------------------------------

class BookListScreen extends StatefulWidget {
  final ApiService api;

  const BookListScreen({super.key, required this.api});

  @override
  State<BookListScreen> createState() => _BookListScreenState();
}

class _BookListScreenState extends State<BookListScreen> {
  bool _loading = true;
  List<BookItem> _books = [];
  String? _warning;
  String _search = '';
  String _selectedClass = 'All';

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    final res = await widget.api.fetchBookList();
    if (!mounted) return;
    setState(() {
      _books = res.data;
      _warning = res.isLive ? null : res.warning;
      _loading = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    final classes = ['All', ..._books.map((b) => b.className).toSet()];
    final q = _search.trim().toLowerCase();
    final filtered = _books.where((b) {
      final matchClass =
          _selectedClass == 'All' || b.className == _selectedClass;
      final matchQuery = q.isEmpty ||
          b.title.toLowerCase().contains(q) ||
          b.subject.toLowerCase().contains(q) ||
          b.publisher.toLowerCase().contains(q) ||
          b.author.toLowerCase().contains(q);
      return matchClass && matchQuery;
    }).toList();

    return Scaffold(
      appBar: AppBar(title: const Text('Book List 2026-27')),
      body: RefreshIndicator(
        onRefresh: _load,
        child: ListView(
          padding: EdgeInsets.zero,
          children: [
            const PageBanner(
              eyebrow: 'Academic Resources',
              title: 'Book List 2026-27',
              subtitle:
                  'Class-wise prescribed textbooks and reference materials.',
            ),
            Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                children: [
                  if (_warning != null)
                    StatusBanner(
                      message: _warning!,
                      onConfigure: _load,
                    ),
                  TextField(
                    decoration: const InputDecoration(
                      labelText: 'Search books',
                      hintText: 'Title, subject, author, publisher...',
                      prefixIcon: Icon(Icons.search_rounded),
                    ),
                    onChanged: (v) => setState(() => _search = v),
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<String>(
                    initialValue: classes.contains(_selectedClass)
                        ? _selectedClass
                        : 'All',
                    decoration: const InputDecoration(labelText: 'Filter Class'),
                    items: classes
                        .map((c) => DropdownMenuItem(value: c, child: Text(c)))
                        .toList(),
                    onChanged: (v) {
                      if (v != null) setState(() => _selectedClass = v);
                    },
                  ),
                  const SizedBox(height: 16),
                  if (_loading)
                    const Padding(
                      padding: EdgeInsets.symmetric(vertical: 40),
                      child: Center(child: CircularProgressIndicator()),
                    )
                  else if (filtered.isEmpty)
                    const Padding(
                      padding: EdgeInsets.symmetric(vertical: 40),
                      child: Center(
                        child: Text(
                          'No published books match your search.',
                          style: TextStyle(color: AppColors.textMuted),
                        ),
                      ),
                    )
                  else
                    ...filtered.map(
                      (b) => Container(
                        margin: const EdgeInsets.only(bottom: 10),
                        padding: const EdgeInsets.all(14),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(16),
                          border: Border.all(color: AppColors.border),
                          boxShadow: AppShadows.card,
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                Container(
                                  padding: const EdgeInsets.symmetric(
                                      horizontal: 9, vertical: 3),
                                  decoration: BoxDecoration(
                                    color: AppColors.navy50,
                                    borderRadius: BorderRadius.circular(20),
                                  ),
                                  child: Text(
                                    b.className,
                                    style: const TextStyle(
                                      fontSize: 11,
                                      fontWeight: FontWeight.w700,
                                      color: AppColors.navy800,
                                    ),
                                  ),
                                ),
                                const SizedBox(width: 8),
                                Text(
                                  b.subject,
                                  style: const TextStyle(
                                    fontSize: 12,
                                    fontWeight: FontWeight.w700,
                                    color: AppColors.gold700,
                                  ),
                                ),
                                const Spacer(),
                                if (b.price != null)
                                  Text(
                                    '₹${b.price!.toStringAsFixed(2)}',
                                    style: const TextStyle(
                                      fontSize: 13,
                                      fontWeight: FontWeight.w800,
                                      color: AppColors.navy900,
                                    ),
                                  ),
                              ],
                            ),
                            const SizedBox(height: 8),
                            Text(
                              b.title,
                              style: const TextStyle(
                                fontSize: 15,
                                fontWeight: FontWeight.w800,
                                color: AppColors.navy900,
                              ),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              'Publisher: ${b.publisher}${b.author.isNotEmpty ? " · Author: ${b.author}" : ""} · ${b.academicYear}',
                              style: const TextStyle(
                                fontSize: 12.5,
                                color: AppColors.textSecondary,
                              ),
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
      ),
    );
  }
}

// -----------------------------------------------------------------------------
// 7. MANDATORY DISCLOSURE & STAFF DIRECTORY
// -----------------------------------------------------------------------------

class MandatoryDisclosureScreen extends StatefulWidget {
  final ApiService api;

  const MandatoryDisclosureScreen({super.key, required this.api});

  @override
  State<MandatoryDisclosureScreen> createState() =>
      _MandatoryDisclosureScreenState();
}

class _MandatoryDisclosureScreenState extends State<MandatoryDisclosureScreen> {
  bool _loading = true;
  List<DisclosureDocument> _documents = [];
  List<StaffMember> _staff = [];
  List<BoardExamResult> _boardResults = [];
  String _staffCategory = 'PGT Teachers';
  String? _warning;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    final results = await Future.wait([
      widget.api.fetchDisclosures(),
      widget.api.fetchPublicStaff(),
      widget.api.fetchBoardResults(),
    ]);
    if (!mounted) return;
    final docsRes = results[0] as ApiResponse<List<DisclosureDocument>>;
    final staffRes = results[1] as ApiResponse<List<StaffMember>>;
    final board = results[2] as List<BoardExamResult>;
    setState(() {
      _documents = docsRes.data;
      _staff = staffRes.data;
      _boardResults = board;
      _warning = (!docsRes.isLive || !staffRes.isLive)
          ? 'Unable to load live disclosure PDFs and staff profiles from server. Tap Retry to refresh.'
          : null;
      _loading = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    final filteredStaff =
        _staff.where((s) => s.category == _staffCategory).toList();

    return Scaffold(
      appBar: AppBar(title: const Text('Mandatory Disclosure')),
      body: RefreshIndicator(
        onRefresh: _load,
        child: ListView(
          padding: EdgeInsets.zero,
          children: [
            const PageBanner(
              eyebrow: 'Mandatory Disclosure',
              title: 'Mandatory Public Disclosure',
              subtitle:
                  'Transparent access to school information, statutory certificates, academic records, staff details and infrastructure.',
            ),
            Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (_warning != null)
                    StatusBanner(
                      message: _warning!,
                      onConfigure: _load,
                    ),
                  const SectionHeader(
                    eyebrow: '01 — School Details',
                    title: 'General Information',
                  ),
                  const SizedBox(height: 12),
                  _KeyValueCard(rows: SchoolConstants.mandatoryDisclosureRows),
                  const SizedBox(height: 22),
                  const SectionHeader(
                    eyebrow: '02 — Statutory Documents',
                    title: 'Documents & Certificates',
                  ),
                  const SizedBox(height: 12),
                  if (_loading)
                    const Center(child: CircularProgressIndicator())
                  else if (_documents.isEmpty)
                    Container(
                      padding: const EdgeInsets.all(16),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(color: AppColors.border),
                      ),
                      child: const Text(
                        'Published statutory PDF documents will appear here when connected to the school server.',
                        style: TextStyle(
                            fontSize: 13, color: AppColors.textSecondary),
                      ),
                    )
                  else
                    ..._documents.map(
                      (doc) => Container(
                        margin: const EdgeInsets.only(bottom: 8),
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(16),
                          boxShadow: AppShadows.card,
                        ),
                        child: Material(
                          color: Colors.white,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(16),
                            side: const BorderSide(color: AppColors.border),
                          ),
                          clipBehavior: Clip.antiAlias,
                          child: ListTile(
                            leading: Container(
                              width: 40,
                              height: 40,
                              decoration: BoxDecoration(
                                color: AppColors.navy50,
                                borderRadius: BorderRadius.circular(10),
                              ),
                              child: const Icon(
                                Icons.picture_as_pdf_rounded,
                                color: AppColors.navy800,
                              ),
                            ),
                            title: Text(
                              doc.title,
                              style: const TextStyle(
                                fontWeight: FontWeight.w700,
                                fontSize: 14,
                                color: AppColors.navy900,
                              ),
                            ),
                            subtitle: Text(
                              '${doc.category}${doc.academicYear.isNotEmpty ? " · ${doc.academicYear}" : ""}',
                            ),
                            trailing: const Icon(Icons.open_in_new_rounded,
                                size: 18),
                            onTap: () => openExternalUrl(
                                context, widget.api.resolveUrl(doc.fileUrl)),
                          ),
                        ),
                      ),
                    ),
                  if (_boardResults.isNotEmpty) ...[
                    const SizedBox(height: 22),
                    const SectionHeader(
                      eyebrow: '03 — Board Results',
                      title: 'CBSE Board Examination Results',
                    ),
                    const SizedBox(height: 12),
                    ..._boardResults.map(
                      (br) => Container(
                        margin: const EdgeInsets.only(bottom: 8),
                        padding: const EdgeInsets.all(14),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(16),
                          border: Border.all(color: AppColors.border),
                          boxShadow: AppShadows.card,
                        ),
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  '${br.className} (${br.year})',
                                  style: const TextStyle(
                                    fontWeight: FontWeight.w800,
                                    color: AppColors.navy900,
                                  ),
                                ),
                                Text(
                                  'Registered: ${br.registeredStudents} · Passed: ${br.passedStudents}',
                                  style: const TextStyle(
                                    fontSize: 12.5,
                                    color: AppColors.textSecondary,
                                  ),
                                ),
                              ],
                            ),
                            Container(
                              padding: const EdgeInsets.symmetric(
                                  horizontal: 10, vertical: 5),
                              decoration: BoxDecoration(
                                color: AppColors.successSoft,
                                borderRadius: BorderRadius.circular(20),
                              ),
                              child: Text(
                                '${br.passPercentage.toStringAsFixed(1)}%',
                                style: const TextStyle(
                                  fontWeight: FontWeight.w800,
                                  color: AppColors.success,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                  const SizedBox(height: 22),
                  const SectionHeader(
                    eyebrow: '04 — Human Resources',
                    title: 'Staff Information',
                  ),
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 8,
                    children: ['PGT Teachers', 'TGT Teachers', 'PRT Teachers']
                        .map((cat) {
                      final selected = cat == _staffCategory;
                      return ChoiceChip(
                        label: Text(cat),
                        selected: selected,
                        selectedColor: AppColors.navy900,
                        backgroundColor: Colors.white,
                        side: BorderSide(
                          color: selected
                              ? AppColors.navy900
                              : AppColors.border,
                        ),
                        labelStyle: TextStyle(
                          color: selected ? Colors.white : AppColors.navy800,
                          fontWeight: FontWeight.w700,
                          fontSize: 12,
                        ),
                        onSelected: (_) =>
                            setState(() => _staffCategory = cat),
                      );
                    }).toList(),
                  ),
                  const SizedBox(height: 10),
                  if (filteredStaff.isEmpty)
                    Container(
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(color: AppColors.border),
                      ),
                      child: Text(
                        'Principal: Ms. Rajani Panda · Student-Teacher Ratio: 1:21\nConnect to server to view published $_staffCategory profiles.',
                        style: const TextStyle(
                          fontSize: 13,
                          height: 1.5,
                          color: AppColors.textSecondary,
                        ),
                      ),
                    )
                  else
                    ...filteredStaff.map(
                      (member) => Container(
                        margin: const EdgeInsets.only(bottom: 8),
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(16),
                          boxShadow: AppShadows.card,
                        ),
                        child: Material(
                          color: Colors.white,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(16),
                            side: const BorderSide(color: AppColors.border),
                          ),
                          clipBehavior: Clip.antiAlias,
                          child: ListTile(
                            leading: CircleAvatar(
                              backgroundColor: AppColors.navy50,
                              backgroundImage: member.photoUrl.isNotEmpty
                                  ? NetworkImage(
                                      widget.api.resolveUrl(member.photoUrl))
                                  : null,
                              child: member.photoUrl.isEmpty
                                  ? Text(
                                      member.name.isNotEmpty
                                          ? member.name[0]
                                          : 'T',
                                      style: const TextStyle(
                                        fontWeight: FontWeight.w800,
                                        color: AppColors.navy800,
                                      ),
                                    )
                                  : null,
                            ),
                            title: Text(
                              member.name,
                              style: const TextStyle(
                                fontWeight: FontWeight.w800,
                                color: AppColors.navy900,
                              ),
                            ),
                            subtitle: Text(
                              '${member.designation}${member.subject.isNotEmpty ? " · ${member.subject}" : ""}',
                            ),
                          ),
                        ),
                      ),
                    ),
                  const SizedBox(height: 22),
                  const SectionHeader(
                    eyebrow: '05 — Campus Infrastructure',
                    title: 'School Infrastructure',
                  ),
                  const SizedBox(height: 12),
                  _KeyValueCard(rows: SchoolConstants.infrastructureRows),
                  const SizedBox(height: 14),
                  SizedBox(
                    width: double.infinity,
                    child: OutlinedButton.icon(
                      onPressed: () => openExternalUrl(
                          context, SchoolConstants.inspectionVideo),
                      icon: const Icon(Icons.play_circle_outline_rounded),
                      label: const Text('Watch Campus Inspection Video'),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _KeyValueCard extends StatelessWidget {
  final List<Map<String, String>> rows;

  const _KeyValueCard({required this.rows});

  @override
  Widget build(BuildContext context) {
    return Container(
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: AppColors.border),
        boxShadow: AppShadows.card,
      ),
      child: Column(
        children: rows.asMap().entries.map((entry) {
          final idx = entry.key;
          final row = entry.value;
          return Container(
            color: idx.isEven ? Colors.white : const Color(0xFFF8FAFC),
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  flex: 2,
                  child: Text(
                    row['label']!.toUpperCase(),
                    style: const TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w700,
                      color: AppColors.textMuted,
                    ),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  flex: 3,
                  child: Text(
                    row['value']!,
                    textAlign: TextAlign.right,
                    style: const TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                      color: AppColors.navy900,
                    ),
                  ),
                ),
              ],
            ),
          );
        }).toList(),
      ),
    );
  }
}

// -----------------------------------------------------------------------------
// 8. AFFILIATION
// -----------------------------------------------------------------------------

class AffiliationScreen extends StatelessWidget {
  const AffiliationScreen({super.key});

  @override
  Widget build(BuildContext context) {
    const summaryRows = [
      {'label': 'School', 'value': SchoolConstants.name},
      {'label': 'Location', 'value': 'Asika, Ganjam, Odisha'},
      {'label': 'Board', 'value': 'CBSE, New Delhi'},
      {'label': 'Affiliation Number', 'value': SchoolConstants.affiliation},
      {'label': 'Classes', 'value': 'Pre-Nursery to Class XII'},
      {'label': 'Streams', 'value': 'Science'},
      {'label': 'Medium', 'value': 'English'},
    ];

    return Scaffold(
      appBar: AppBar(title: const Text('School Affiliation')),
      body: ListView(
        padding: EdgeInsets.zero,
        children: [
          const PageBanner(
            eyebrow: 'Affiliation',
            title: 'School Affiliation',
            subtitle:
                'De-Paul Senior Secondary School, Asika is affiliated with the Central Board of Secondary Education, New Delhi.',
          ),
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              children: [
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(24),
                  decoration: BoxDecoration(
                    gradient: const LinearGradient(
                      colors: [AppColors.navy950, AppColors.navy800],
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                    ),
                    borderRadius: BorderRadius.circular(22),
                    boxShadow: AppShadows.elevated,
                  ),
                  child: Column(
                    children: [
                      const SchoolCrest(size: 64, showBorder: true),
                      const SizedBox(height: 14),
                      const Text(
                        'CBSE',
                        style: TextStyle(
                          fontSize: 38,
                          fontWeight: FontWeight.w900,
                          color: Colors.white,
                        ),
                      ),
                      const SizedBox(height: 4),
                      const Text(
                        'CENTRAL BOARD OF SECONDARY EDUCATION',
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w700,
                          letterSpacing: 1.4,
                          color: AppColors.gold300,
                        ),
                      ),
                      const SizedBox(height: 18),
                      Container(
                        width: double.infinity,
                        padding: const EdgeInsets.all(16),
                        decoration: BoxDecoration(
                          color: Colors.white.withValues(alpha: 0.08),
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(
                            color: AppColors.gold400.withValues(alpha: 0.35),
                          ),
                        ),
                        child: const Column(
                          children: [
                            Text(
                              'AFFILIATION NO.',
                              style: TextStyle(
                                fontSize: 10.5,
                                fontWeight: FontWeight.w700,
                                letterSpacing: 1.6,
                                color: AppColors.gold300,
                              ),
                            ),
                            SizedBox(height: 4),
                            Text(
                              SchoolConstants.affiliation,
                              style: TextStyle(
                                fontSize: 28,
                                fontWeight: FontWeight.w900,
                                color: Colors.white,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 16),
                _KeyValueCard(rows: summaryRows),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

// -----------------------------------------------------------------------------
// 9. CONTACT US
// -----------------------------------------------------------------------------

class ContactScreen extends StatelessWidget {
  final ApiService api;

  const ContactScreen({super.key, required this.api});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Contact Us')),
      body: ListView(
        padding: EdgeInsets.zero,
        children: [
          const PageBanner(
            eyebrow: 'Contact',
            title: 'Get in Touch',
            subtitle:
                'We are glad to answer questions from parents, students and visitors. Reach us by phone, email or visit the campus.',
          ),
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                _ContactActionCard(
                  icon: Icons.location_on_outlined,
                  label: 'Address',
                  value: SchoolConstants.address,
                  onTap: () =>
                      openExternalUrl(context, SchoolConstants.mapsUrl),
                ),
                const SizedBox(height: 10),
                _ContactActionCard(
                  icon: Icons.phone_outlined,
                  label: 'Phone',
                  value: SchoolConstants.phone,
                  onTap: () => openExternalUrl(
                      context, 'tel:${SchoolConstants.phoneHref}'),
                ),
                const SizedBox(height: 10),
                _ContactActionCard(
                  icon: Icons.email_outlined,
                  label: 'Email',
                  value: SchoolConstants.email,
                  onTap: () => openExternalUrl(
                      context, 'mailto:${SchoolConstants.email}'),
                ),
                const SizedBox(height: 16),
                EnquiryFormCard(api: api),
                const SizedBox(height: 16),
                Container(
                  padding: const EdgeInsets.all(18),
                  decoration: BoxDecoration(
                    gradient: const LinearGradient(
                      colors: [AppColors.navy950, AppColors.navy800],
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                    ),
                    borderRadius: BorderRadius.circular(20),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'OFFICIAL LINKS',
                        style: TextStyle(
                          fontSize: 11.5,
                          fontWeight: FontWeight.w800,
                          letterSpacing: 1.5,
                          color: AppColors.gold300,
                        ),
                      ),
                      const SizedBox(height: 12),
                      Wrap(
                        spacing: 10,
                        runSpacing: 10,
                        children: [
                          ElevatedButton.icon(
                            onPressed: () => openExternalUrl(
                                context, SchoolConstants.youtube),
                            style: ElevatedButton.styleFrom(
                              backgroundColor: AppColors.gold400,
                              foregroundColor: AppColors.navy950,
                              minimumSize: const Size(0, 42),
                            ),
                            icon:
                                const Icon(Icons.play_arrow_rounded, size: 18),
                            label: const Text('YouTube Channel'),
                          ),
                          OutlinedButton.icon(
                            onPressed: () => openExternalUrl(
                                context, SchoolConstants.magazine),
                            style: OutlinedButton.styleFrom(
                              foregroundColor: Colors.white,
                              side: const BorderSide(color: AppColors.navy400),
                              minimumSize: const Size(0, 42),
                            ),
                            icon: const Icon(Icons.menu_book_rounded, size: 17),
                            label: const Text('School Magazine'),
                          ),
                          OutlinedButton.icon(
                            onPressed: () => openExternalUrl(
                                context, SchoolConstants.mapsUrl),
                            style: OutlinedButton.styleFrom(
                              foregroundColor: Colors.white,
                              side: const BorderSide(color: AppColors.navy400),
                              minimumSize: const Size(0, 42),
                            ),
                            icon: const Icon(Icons.map_outlined, size: 17),
                            label: const Text('Google Maps'),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _ContactActionCard extends StatelessWidget {
  final IconData icon;
  final String label;
  final String value;
  final VoidCallback onTap;

  const _ContactActionCard({
    required this.icon,
    required this.label,
    required this.value,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(18),
      child: Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(18),
          border: Border.all(color: AppColors.border),
          boxShadow: AppShadows.card,
        ),
        child: Row(
          children: [
            Container(
              width: 44,
              height: 44,
              decoration: BoxDecoration(
                color: AppColors.gold50,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Icon(icon, color: AppColors.navy800),
            ),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    label.toUpperCase(),
                    style: const TextStyle(
                      fontSize: 10.5,
                      fontWeight: FontWeight.w800,
                      letterSpacing: 1.2,
                      color: AppColors.gold700,
                    ),
                  ),
                  const SizedBox(height: 3),
                  Text(
                    value,
                    style: const TextStyle(
                      fontSize: 13.5,
                      fontWeight: FontWeight.w700,
                      color: AppColors.navy900,
                    ),
                  ),
                ],
              ),
            ),
            const Icon(Icons.chevron_right_rounded,
                color: AppColors.textMuted),
          ],
        ),
      ),
    );
  }
}
