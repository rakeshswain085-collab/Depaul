import 'package:flutter/material.dart';

import '../models/models.dart';
import '../services/api_service.dart';
import '../theme/app_theme.dart';
import '../widgets/common_widgets.dart';

class UpdatesScreen extends StatefulWidget {
  final ApiService api;
  final int initialTab;

  const UpdatesScreen({
    super.key,
    required this.api,
    this.initialTab = 0,
  });

  @override
  State<UpdatesScreen> createState() => _UpdatesScreenState();
}

class _UpdatesScreenState extends State<UpdatesScreen>
    with SingleTickerProviderStateMixin {
  late TabController _tabController;
  final TextEditingController _searchCtrl = TextEditingController();

  bool _loadingNotices = true;
  bool _loadingEvents = true;
  List<NoticeItem> _notices = [];
  List<SchoolEventItem> _events = [];
  String? _noticesWarning;
  String? _eventsWarning;
  String _eventFilter = 'All';
  String _noticeSearch = '';
  late String _lastBaseUrl;

  @override
  void initState() {
    super.initState();
    _lastBaseUrl = widget.api.baseUrl;
    widget.api.addListener(_onApiChanged);
    _tabController =
        TabController(length: 2, vsync: this, initialIndex: widget.initialTab);
    _loadAll();
  }

  @override
  void dispose() {
    widget.api.removeListener(_onApiChanged);
    _tabController.dispose();
    _searchCtrl.dispose();
    super.dispose();
  }

  void _onApiChanged() {
    if (widget.api.baseUrl != _lastBaseUrl) {
      _lastBaseUrl = widget.api.baseUrl;
      _loadAll();
    }
  }

  Future<void> _loadAll() async {
    await Future.wait([_loadNotices(), _loadEvents()]);
  }

  Future<void> _loadNotices() async {
    setState(() => _loadingNotices = true);
    final res = await widget.api.fetchNotices();
    if (!mounted) return;
    setState(() {
      _notices = res.data;
      _noticesWarning = res.isLive ? null : res.warning;
      _loadingNotices = false;
    });
  }

  Future<void> _loadEvents() async {
    setState(() => _loadingEvents = true);
    final res = await widget.api.fetchEvents();
    if (!mounted) return;
    setState(() {
      _events = res.data;
      _eventsWarning = res.isLive ? null : res.warning;
      _loadingEvents = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Container(
          decoration: const BoxDecoration(
            color: AppColors.navy950,
            borderRadius: BorderRadius.vertical(bottom: Radius.circular(22)),
          ),
          padding: const EdgeInsets.fromLTRB(16, 10, 16, 14),
          child: Container(
            padding: const EdgeInsets.all(4),
            decoration: BoxDecoration(
              color: Colors.white.withValues(alpha: 0.08),
              borderRadius: BorderRadius.circular(14),
            ),
            child: TabBar(
              controller: _tabController,
              dividerColor: Colors.transparent,
              indicatorSize: TabBarIndicatorSize.tab,
              indicator: BoxDecoration(
                color: AppColors.gold400,
                borderRadius: BorderRadius.circular(11),
              ),
              labelColor: AppColors.navy950,
              unselectedLabelColor: AppColors.navy200,
              labelStyle: const TextStyle(
                fontWeight: FontWeight.w900,
                fontSize: 12.5,
                letterSpacing: 0.5,
              ),
              tabs: [
                Tab(height: 38, text: 'NOTICES (${_notices.length})'),
                Tab(height: 38, text: 'EVENTS (${_events.length})'),
              ],
            ),
          ),
        ),
        Expanded(
          child: TabBarView(
            controller: _tabController,
            children: [
              _buildNoticesTab(),
              _buildEventsTab(),
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildNoticesTab() {
    if (_loadingNotices) {
      return const Center(child: CircularProgressIndicator());
    }

    final q = _noticeSearch.trim().toLowerCase();
    final filtered = q.isEmpty
        ? _notices
        : _notices
            .where((n) =>
                n.title.toLowerCase().contains(q) ||
                n.description.toLowerCase().contains(q))
            .toList();

    return RefreshIndicator(
      onRefresh: _loadNotices,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (_noticesWarning != null)
            StatusBanner(
              message: _noticesWarning!,
              onConfigure: _loadNotices,
            ),
          TextField(
            controller: _searchCtrl,
            decoration: InputDecoration(
              hintText: 'Search notices & circulars...',
              prefixIcon: const Icon(Icons.search_rounded),
              suffixIcon: _noticeSearch.isNotEmpty
                  ? IconButton(
                      icon: const Icon(Icons.close_rounded, size: 18),
                      onPressed: () {
                        _searchCtrl.clear();
                        setState(() => _noticeSearch = '');
                      },
                    )
                  : null,
              filled: true,
              fillColor: Colors.white,
            ),
            onChanged: (val) => setState(() => _noticeSearch = val),
          ),
          const SizedBox(height: 14),
          if (filtered.isEmpty)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 48),
              child: Center(
                child: Text(
                  _noticesWarning != null
                      ? 'Could not load notices from server.'
                      : (q.isEmpty
                          ? 'No published notices available.'
                          : 'No published notices match your search.'),
                  style: const TextStyle(color: AppColors.textMuted),
                ),
              ),
            )
          else
            ...filtered.map((notice) => _NoticeCard(
                  notice: notice,
                  api: widget.api,
                )),
        ],
      ),
    );
  }

  Widget _buildEventsTab() {
    if (_loadingEvents) {
      return const Center(child: CircularProgressIndicator());
    }
    final filtered = _events.where((e) {
      if (_eventFilter == 'All') return true;
      return e.status.toLowerCase() == _eventFilter.toLowerCase();
    }).toList();

    return RefreshIndicator(
      onRefresh: _loadEvents,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (_eventsWarning != null)
            StatusBanner(
              message: _eventsWarning!,
              onConfigure: _loadEvents,
            ),
          Wrap(
            spacing: 8,
            children: ['All', 'Upcoming', 'Completed'].map((filter) {
              final selected = _eventFilter == filter;
              return ChoiceChip(
                label: Text(filter),
                selected: selected,
                selectedColor: AppColors.navy900,
                backgroundColor: Colors.white,
                side: BorderSide(
                  color: selected ? AppColors.navy900 : AppColors.border,
                ),
                labelStyle: TextStyle(
                  color: selected ? Colors.white : AppColors.navy800,
                  fontWeight: FontWeight.w700,
                  fontSize: 12.5,
                ),
                onSelected: (_) => setState(() => _eventFilter = filter),
              );
            }).toList(),
          ),
          const SizedBox(height: 12),
          if (filtered.isEmpty)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 48),
              child: Center(
                child: Text(
                  _eventsWarning != null
                      ? 'Could not load events from server.'
                      : (_events.isEmpty
                          ? 'No published events available.'
                          : 'No events match the selected filter.'),
                  style: const TextStyle(color: AppColors.textMuted),
                ),
              ),
            )
          else
            ...filtered.map((event) => _EventCard(event: event, api: widget.api)),
        ],
      ),
    );
  }
}

class _NoticeCard extends StatelessWidget {
  final NoticeItem notice;
  final ApiService api;

  const _NoticeCard({required this.notice, required this.api});

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(
          color: notice.isLatest ? AppColors.gold300 : AppColors.border,
          width: notice.isLatest ? 1.5 : 1,
        ),
        boxShadow: notice.isLatest ? AppShadows.goldAccent : AppShadows.card,
      ),
      child: InkWell(
        onTap: () => showNoticeDetailSheet(context, notice: notice, api: api),
        child: IntrinsicHeight(
          child: Row(
            children: [
              if (notice.isLatest)
                Container(
                  width: 5,
                  color: AppColors.gold400,
                ),
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Container(
                            padding: const EdgeInsets.symmetric(
                                horizontal: 10, vertical: 4),
                            decoration: BoxDecoration(
                              color: notice.isLatest
                                  ? AppColors.gold100
                                  : AppColors.navy50,
                              borderRadius: BorderRadius.circular(20),
                            ),
                            child: Text(
                              notice.isLatest ? 'LATEST NOTICE' : 'CIRCULAR',
                              style: TextStyle(
                                fontSize: 10,
                                fontWeight: FontWeight.w800,
                                letterSpacing: 0.9,
                                color: notice.isLatest
                                    ? AppColors.gold700
                                    : AppColors.navy700,
                              ),
                            ),
                          ),
                          const Spacer(),
                          const Icon(Icons.calendar_today_outlined,
                              size: 13, color: AppColors.textMuted),
                          const SizedBox(width: 4),
                          Text(
                            formatSchoolDate(notice.date),
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                              color: AppColors.textMuted,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 10),
                      Text(
                        notice.title,
                        style: const TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w800,
                          color: AppColors.navy900,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        notice.description,
                        style: const TextStyle(
                          fontSize: 13.5,
                          height: 1.5,
                          color: AppColors.textSecondary,
                        ),
                      ),
                      if (notice.pdfUrl.isNotEmpty) ...[
                        const SizedBox(height: 12),
                        OutlinedButton.icon(
                          onPressed: () => openExternalUrl(
                              context, api.resolveUrl(notice.pdfUrl)),
                          icon: const Icon(Icons.picture_as_pdf_outlined,
                              size: 18),
                          label: const Text('View Attachment'),
                          style: OutlinedButton.styleFrom(
                            minimumSize: const Size(0, 40),
                            padding: const EdgeInsets.symmetric(
                                horizontal: 14, vertical: 8),
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _EventCard extends StatelessWidget {
  final SchoolEventItem event;
  final ApiService api;

  const _EventCard({required this.event, required this.api});

  @override
  Widget build(BuildContext context) {
    final isUpcoming = event.status.toLowerCase() == 'upcoming';
    final imageUrl = api.resolveUrl(event.imageUrl);

    return Container(
      margin: const EdgeInsets.only(bottom: 14),
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: AppColors.border),
        boxShadow: AppShadows.card,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (imageUrl.isNotEmpty)
            AspectRatio(
              aspectRatio: 16 / 9,
              child: SchoolNetworkImage(
                imageUrl: imageUrl,
                fit: BoxFit.cover,
                fallback: Container(
                  color: AppColors.navy50,
                  alignment: Alignment.center,
                  child: const Icon(
                    Icons.event_rounded,
                    size: 40,
                    color: AppColors.navy400,
                  ),
                ),
              ),
            ),
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 10, vertical: 4),
                      decoration: BoxDecoration(
                        color:
                            isUpcoming ? AppColors.gold100 : AppColors.navy50,
                        borderRadius: BorderRadius.circular(20),
                      ),
                      child: Text(
                        event.status.toUpperCase(),
                        style: TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.w800,
                          letterSpacing: 0.8,
                          color: isUpcoming
                              ? AppColors.gold700
                              : AppColors.navy700,
                        ),
                      ),
                    ),
                    const Spacer(),
                    const Icon(Icons.calendar_today_outlined,
                        size: 13, color: AppColors.textMuted),
                    const SizedBox(width: 4),
                    Text(
                      formatSchoolDate(event.eventDate),
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: AppColors.textMuted,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                Text(
                  event.title,
                  style: const TextStyle(
                    fontSize: 16.5,
                    fontWeight: FontWeight.w800,
                    color: AppColors.navy900,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  event.description,
                  style: const TextStyle(
                    fontSize: 13.5,
                    height: 1.5,
                    color: AppColors.textSecondary,
                  ),
                ),
                if (event.venue.isNotEmpty) ...[
                  const SizedBox(height: 12),
                  Container(
                    padding: const EdgeInsets.symmetric(
                        horizontal: 10, vertical: 6),
                    decoration: BoxDecoration(
                      color: AppColors.background,
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Icon(Icons.location_on_outlined,
                            size: 15, color: AppColors.navy600),
                        const SizedBox(width: 5),
                        Text(
                          event.venue,
                          style: const TextStyle(
                            fontSize: 12.5,
                            fontWeight: FontWeight.w700,
                            color: AppColors.navy800,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}
