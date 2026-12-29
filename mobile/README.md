# De-Paul Senior Secondary School — Flutter Mobile App (Android & iOS)

Flutter application for **De-Paul Senior Secondary School, Asika** connecting to the existing Next.js / Express backend APIs under `frontend/` and `backend/`.

## Features
- **Home**: School hero, CBSE Affiliation card (`1530153`), live notice highlight, leadership messages, upcoming events, and quick directory.
- **Updates (Notices & Events)**: Live announcements with PDF attachments, upcoming/completed school events, and pull-to-refresh.
- **Examination Results**: Student portal supporting academic year, class, dynamic examination selection, roll/serial number lookup, and subject-wise marksheet display.
- **Admission**: Admission procedure, schedule, required documents, office hours, and live Admission Enquiry submission (`POST /api/enquiries`).
- **School Directory**: About Us, Academics, Campus & Facilities, Achievements, Photo Gallery (with lightbox), Book List 2026-27, Mandatory Disclosure & Staff Directory, Affiliation, and Contact Us.
- **Admin Portal**: Administrator sign-in (`POST /api/admin/login`) to publish/delete notices, create events, and update admission enquiry statuses.

## Running the App

```bash
cd mobile
flutter pub get
flutter run
```

### Connecting to Your Server
- **Android Emulator**: defaults to `http://10.0.2.2:3000`
- **iOS Simulator**: defaults to `http://localhost:3000`
- **Production / Custom URL**: pass `--dart-define=API_BASE_URL=https://your-domain.example` or tap the **Settings (gear)** icon in the app bar to change and save the server URL at runtime.
