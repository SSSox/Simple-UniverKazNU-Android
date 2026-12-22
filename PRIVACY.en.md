[Русский](PRIVACY.md) · [Қазақша](PRIVACY.kz.md) · **English**

# Privacy policy · Univer · KazNU (Android)

Effective from version **2.0** (29 October 2026), last revised 21 December 2026.

The app is an unofficial client of the [Univer KazNU](https://univer.kaznu.kz/) website: it opens the site in a built-in WebView, keeps you signed in and makes the pages convenient on a phone. The app is not affiliated with Al-Farabi KazNU and has no server of its own.

## What data is processed

| Data | Where it is stored | Where it is sent |
|---|---|---|
| Univer login and password | Only on the phone, in a file encrypted with AES-GCM under an Android Keystore key (and a PIN-derived key when the PIN code is on) | Only to `https://univer.kaznu.kz`, into the site's own sign-in form |
| Cookies and site data (session, page settings; a copy of the Bachelor home: classes of this week and the start of the next, course totals (after the exam: the exam score, the total and the letter from the current attestation), up to 10 latest grades from the journal (course, date, the class label such as “seminar 4” and the score; no topics), recent requests and this week's independent work, as text for your account and language; the numbers of UMKD files already seen on a course page, to mark new ones; also for your account: which syllabus is yours and the syllabus lists of your courses, topics, maximum scores and independent-work names from syllabi, which the journal uses to show what a grade was given for and the schedule weeks already read, distance-course tasks, the number of unanswered questionnaires) | The app's WebView storage | Only to the Univer site and KazNU Moodle (`dl.kaznu.kz`, `dl.kaznu.edu.kz`) when you sign in through Univer |
| Cookies and sign-ins of sites opened from links | A separate WebView profile of the app | Only to the sites whose links you tapped; Univer and Moodle do not get them |
| Downloaded files | The phone's Downloads folder and the app's downloads list (file name, size, date, section). For the search in Downloads the text of documents is kept in the app's temporary folder; it is deleted with the entry and on sign-out | Nowhere. With a PIN, download notifications do not name the file |
| Grade report (PDF or PNG), the two-week schedule (.ics or PNG) | The app's temporary folder; deleted on sign-out, and once older than an hour at the next app start or new report | Only to the app you pick in the Share sheet, or to the print service |
| The saved week of the schedule and its odd or even neighbour (courses, times, rooms, teachers) | A file in the app's folder, not backed up; deleted on sign-out | Nowhere. The network error screen (the day's classes), the "Offline schedule" screen, the "Today’s classes" widget and class reminders show it; with a PIN the widget and reminders do not name the course. While the site is open in the app, the schedule is read from Univer once a day so the widget knows the current week |
| The latest journal totals (courses and scores you saw in the journal or Кабинет; after the exam, the exam score, total and letter read on the Bachelor home) | A file in the app's folder, not backed up; replaced each time you view the journal, deleted on sign-out | Nowhere. The network error screen shows them when the site does not open; screenshots are blocked while they are on screen |
| The exam, midterm and consultation schedule (course, time, room) | A file in the app's folder, not backed up; deleted on sign-out | Nowhere. The network error screen shows the upcoming ones, and once the semester's classes are over so do the widget and the offline schedule; exams get reminders the evening before and before the start when reminders are on; with a PIN neither the reminder nor the widget names the course |
| Copies of the record book (terms, courses, credits, scores and letters), the UMKD course list and the teachers (advisor and last term's teachers) as text, with the date saved, for your account and language | A file in the app's folder, not backed up; the teacher list also in the WebView storage. Replaced each time the section opens; another account's copy is deleted; all deleted on sign-out | Nowhere. While the section loads or if it fails to open, the app shows the copy with its date; the network error screen shows all three copies; while it is on screen, screenshots are blocked. Locking with the PIN takes the copy off the screen |
| The journal goal and the "new" marks | The app's WebView storage | Nowhere |
| Journal totals and class scores with the class label such as «семинар 4», so a notification names the course and the work (only while they are on) | A file in the app's folder, not backed up; deleted when the notifications are turned off and on sign-out | Nowhere. The check itself sends one GET of the journal to `https://univer.kaznu.kz` with the current session's cookies, without a password and without forms. If the site renews the session cookie in its answer, the app keeps it as a browser would, so a check extends the session on the site. Checks run every 5 minutes while the app is open and every 15 minutes for two hours after you leave it; the session on the site stays open all that time. After that, while notifications are on, a check runs about every 3 hours and also extends the session |
| An "Add to calendar" event (title, time, room) | The app does not keep it | To the calendar app the button opens. From then on the calendar keeps the event and may sync it with its own account |
| Settings (language, text size, tiles, PIN code) | The app's settings on the phone | Nowhere |
| Update check (the version found, the check time) | The app's settings on the phone | A plain request without a login or cookies goes to `github.com`: GitHub sees the IP address and the app's name |

- The app does **not** collect analytics, show ads, use third-party tracking SDKs or send data to the developer.
- The Univer site puts Google Analytics on its pages. The app does not load it: in the site window and in the documents and Moodle window, requests to Google Analytics and Google Tag Manager never reach the network, so Google Analytics does not receive which pages you open. The links window does not block them. Pages may still include other third-party services themselves; the app does not add them. Third-party cookies are disabled in the WebView.
- Distance-course task information is read from the same Univer pages you would open manually and cached for 5 minutes in the site tab only.
- When it opens, the GPA calculator reads Univer's current attestation page (one read request, and one more for each tap on «Refresh from attestation») and puts the courses, credits, letters and midterm scores into the calculator's fields. These values are stored nowhere and are gone once the page is closed.
- The update file is downloaded only after you tap "Install", is kept in the app's temporary folder and is deleted after installation.
- Cloud backup of app data and transfer to another device are disabled.

## Deleting data

- "Sign out" deletes the WebView cookies, storage and cache, including the link window's data, grade reports, the saved schedule, the exam schedule, journal totals, the record book, UMKD and teacher copies, the encrypted login and password and the PIN; the text of documents kept for the search in Downloads; reminders and background grade checks stop. Language and other settings, the downloads list and the files themselves in Downloads stay. If signing out is interrupted (say, the phone turns off), the app finishes the deletion at the next start.
- "File for a fault report" in Settings saves to Downloads only the app, Android and WebView versions, the screen size and the app settings (yes/no for saved sign-in, PIN and pause). It holds no login, password, cookies, page addresses or grades; the file stays with you until you send it yourself.
- "Delete data and sign in again" on the PIN screen (if the PIN is forgotten) deletes the same.
- Uninstalling the app deletes all of its data; downloaded files stay in Downloads.

## Permissions

Internet and network state are needed for the site to work, notifications for download progress, class reminders and new-grade messages, a foreground service for downloads, starting after the phone restarts to bring back reminders, the widget and grade checks, storage write access only on Android 7–9 to save files to Downloads; the camera is opened by the system camera app only when you choose "Take photo" for an attachment; installing apps is needed only to update Univer itself, and you allow it separately.

Questions and data requests: through the app's publication page or the developer contacts listed there.
