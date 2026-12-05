# Tích hợp Firebase cho website STEM v24

## Trạng thái
- Website giữ nguyên nội dung học tập, ôn tập, hình ảnh và video của v24.
- Đã thêm lớp kết nối Firebase Authentication + Cloud Firestore (SDK compat CDN).
- Học sinh đăng nhập ẩn danh để có UID riêng; mỗi lần bấm Bắt đầu tạo một attempt riêng. Hồ sơ học sinh được gom theo UID, lịch sử nằm trong `students/{uid}/attempts/{attemptId}`.
- Giáo viên đăng nhập email/mật khẩu trong khu vực Giáo viên. Dashboard đọc danh sách học sinh và lịch sử.
- Chưa thể kết nối thực tế cho tới khi điền Firebase Web config của dự án bạn vào `index.html`.

## 1. Điền Firebase Web config
Firebase Console → Project settings (bánh răng) → General → Your apps → ứng dụng `STEM_HocSinh` → SDK setup and configuration → Config.
Trong `index.html`, tìm `const FIREBASE_CONFIG` và thay các giá trị `PASTE_...` bằng đúng cấu hình của dự án. Không gửi private key hoặc mật khẩu.

## 2. Bật đăng nhập ẩn danh cho học sinh
Authentication → Sign-in method → Add new provider → Anonymous → Enable → Save.
Email/Password đã bật cho giáo viên thì giữ nguyên.

## 3. Tạo teacher document
Collection: `teachers`; Document ID phải đúng User UID trong Authentication → Users. Fields:
- `email` (string): email tài khoản giáo viên
- `role` (string): `teacher`
- `active` (boolean): `true`
- `createdAt` (timestamp)
Nếu trước đó đã tạo collection có tên `Giáo viên`, tạo thêm collection `teachers` theo cấu trúc trên (không xóa collection cũ).

## 4. Firestore Rules
Firestore → Rules, thay toàn bộ bằng quy tắc sau rồi Publish. Quy tắc cho phép người học ẩn danh chỉ đọc/ghi hồ sơ của UID mình; giáo viên chỉ đọc dữ liệu khi có document `teachers/{uid}` hợp lệ. Không cho client tự cấp quyền giáo viên.

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function signedIn() { return request.auth != null; }
    function isTeacher() {
      return signedIn()
        && exists(/databases/$(database)/documents/teachers/$(request.auth.uid))
        && get(/databases/$(database)/documents/teachers/$(request.auth.uid)).data.role == 'teacher'
        && get(/databases/$(database)/documents/teachers/$(request.auth.uid)).data.active == true;
    }
    match /teachers/{uid} {
      allow read: if signedIn() && request.auth.uid == uid;
      allow create, update, delete: if false;
    }
    match /deletedStudentIdentities/{identityKey} {
      // Học sinh chỉ cần đọc để biết UID học sinh đã bị giáo viên xóa và ngừng đồng bộ lại.
      allow read: if signedIn();
      // Chỉ giáo viên có quyền tạo/cập nhật/xóa dấu xóa.
      allow create, update, delete: if isTeacher();
    }
    match /students/{uid} {
      allow create, read, update: if signedIn() && request.auth.uid == uid || isTeacher();
      allow delete: if isTeacher();
      match /attempts/{attemptId} {
        allow create, read, update: if signedIn() && request.auth.uid == uid || isTeacher();
        allow delete: if isTeacher();
      }
    }
  }
}
```

## 5. Cách kiểm tra
1. Deploy website lên GitHub Pages sau khi điền config.
2. Mở website, nhập tên/lớp, bắt đầu và trả lời một số câu trong Học tập.
3. Firestore → Data: kiểm tra `students` → UID → `attempts` có bản ghi.
4. Mở Khu vực giáo viên ở thanh dưới, đăng nhập email/mật khẩu. Tài khoản phải có document `teachers/{UID}`.

## Phân loại kết quả
Tỷ lệ đúng/sai chỉ lấy 8 câu hỏi có đáp án chấm đúng/sai trong phần Học tập: `n1q1`, `n1q2`, `n1videoq1`, `n1videoq2`, `n2q1`, `n2t2`, `n2t3`, `t3q`. Dự đoán, video đã xem, câu ghi nhận, câu tự luận, ý tưởng và các hoạt động khám phá không đưa vào mẫu số. Các bài Ôn tập hiện được giữ nguyên và chưa đưa vào thống kê Học tập.

## Lưu ý
- Đây là tích hợp Firestore/Auth; Storage chưa cần bật vì ảnh/video bài học hiện được phục vụ trực tiếp từ các tệp trong GitHub Pages. Nếu sau này giáo viên tải tệp lên từ dashboard, mới cần thêm dịch vụ lưu trữ ngoài như Supabase Storage.
- Không bật quyền Firestore công khai. Không đưa mật khẩu, service account key hoặc Supabase service-role key vào website.
- Lịch sử lần học được lưu riêng. Dữ liệu localStorage vẫn giữ để trang học tiếp tục hoạt động khi mạng chập chờn; đồng bộ đám mây cần có kết nối mạng.

## Cải thiện v30
- Khi tên/lớp thay đổi trên cùng trình duyệt, website tạo phiên Anonymous Auth mới để tránh ghi đè/gộp trực tiếp hồ sơ của học sinh trước. Nếu học sinh dùng thiết bị khác, Anonymous Auth vẫn tạo UID khác; không thể tự nhận diện chắc chắn cùng một em nếu không có mã học sinh/tài khoản riêng.
- Khi giáo viên xóa hồ sơ, website tạo dấu xóa tại `deletedStudentIdentities/{studentUid}` để chặn đồng bộ tái tạo hồ sơ trên UID đã bị xóa. Nếu cần cho phép UID đó tham gia lại, giáo viên phải xóa dấu xóa tương ứng sau khi xác minh. Học sinh dùng thiết bị khác có UID ẩn danh khác; không thể tự nhận diện cùng một em nếu chưa có mã học sinh hoặc tài khoản riêng.
- Firestore Rules cần bổ sung match `deletedStudentIdentities` như đoạn trong mục 4 trước khi deploy bản này.
- Thống kê đã bổ sung hai câu trắc nghiệm mới của Nhiệm vụ 2 Tình huống 3 và Nhiệm vụ 3 Thử tài kết hợp vật liệu. Tổng số câu thống kê hiện là 8.

## 6. Khôi phục tiến độ và thống kê kết quả gần nhất
- Lượt học đang làm được lưu với `status: "in_progress"`; khi học sinh hoàn thành trang cuối, lượt đó chuyển thành `status: "completed"`.
- Nhập lại đúng họ tên/lớp trên cùng trình duyệt sẽ khôi phục lượt đang làm hoặc mở kết quả hoàn thành gần nhất; không tự tạo lượt mới.
- Học sinh chủ động bấm **Làm lại bài** trên trang kết quả để tạo attempt mới. Attempt mới chỉ trở thành kết quả chính thức sau khi hoàn thành.
- Dashboard chỉ lấy attempt hoàn thành gần nhất của từng UID để tính tỷ lệ đúng/sai và danh sách học sinh trả lời từng câu. Các attempt cũ vẫn được giữ trong lịch sử.
- Vì học sinh hiện dùng Anonymous Authentication, UID phụ thuộc phiên trình duyệt/thiết bị. Chỉ nhập họ tên/lớp không thể khôi phục chắc chắn trên thiết bị khác hoặc sau khi mất phiên; cần bổ sung định danh/tài khoản ở giai đoạn sau nếu muốn hỗ trợ trường hợp đó.

## 7. Đăng nhập bằng mã học sinh 6 ký tự (bản cập nhật)
- Trang học sinh giữ bố cục/thiết kế hiện tại; ô nhập tên và lớp được thay bằng một ô mã học sinh 6 ký tự. Sau khi xác thực, tên và lớp được hiển thị cố định phía trên, không nằm đè lên nội dung bài.
- Mỗi mã được chuẩn hóa chữ in hoa và băm SHA-256 trước khi tra cứu trong `studentCodes/{codeHash}`. Mã gốc không được nhúng trong JavaScript công khai.
- Giáo viên đăng nhập → Quản lý mã học sinh → dán danh sách 3 cột (Họ tên, Lớp, Mã) phân cách bằng tab → Nhập / cập nhật mã học sinh. Mã được lưu ở dạng băm; Firestore giữ mã học sinh ID ổn định để khôi phục tiến trình giữa các thiết bị.
- Danh sách mã do giáo viên quản lý. Không xóa hồ sơ học sinh cũ hoặc collection `students` cũ trong quá trình cập nhật.

### Firestore Rules cần cập nhật
Thêm các hàm/khối dưới đây vào rules hiện tại. Quy tắc này thay thế quyền truy cập cũ của `students/{uid}` và `students/{uid}/attempts/{attemptId}` để cho phép thiết bị đã xác thực mã truy cập đúng hồ sơ ổn định. Giáo viên vẫn được quản lý toàn bộ dữ liệu.

```javascript
function signedIn() { return request.auth != null; }
function isTeacher() {
  return signedIn()
    && exists(/databases/$(database)/documents/teachers/$(request.auth.uid))
    && get(/databases/$(database)/documents/teachers/$(request.auth.uid)).data.role == 'teacher'
    && get(/databases/$(database)/documents/teachers/$(request.auth.uid)).data.active == true;
}
function hasStudentSession(studentId) {
  let sessionPath = /databases/$(database)/documents/studentSessions/$(request.auth.uid);
  let sessionData = get(sessionPath).data;
  let codePath = /databases/$(database)/documents/studentCodes/$(sessionData.codeHash);
  return signedIn()
    && exists(sessionPath)
    && sessionData.studentId == studentId
    && exists(codePath)
    && get(codePath).data.active == true
    && get(codePath).data.studentId == studentId;
}
match /studentCodes/{codeHash} {
  allow get: if signedIn();
  allow list: if isTeacher();
  allow create, update, delete: if isTeacher();
}
match /studentSessions/{authUid} {
  allow read: if signedIn() && request.auth.uid == authUid || isTeacher();
  allow create, update: if signedIn() && request.auth.uid == authUid
    && exists(/databases/$(database)/documents/studentCodes/$(request.resource.data.codeHash))
    && get(/databases/$(database)/documents/studentCodes/$(request.resource.data.codeHash)).data.active == true
    && get(/databases/$(database)/documents/studentCodes/$(request.resource.data.codeHash)).data.studentId == request.resource.data.studentId;
  allow delete: if isTeacher();
}
match /students/{studentId} {
  allow create, read, update: if isTeacher() || hasStudentSession(studentId);
  allow delete: if isTeacher();
  match /attempts/{attemptId} {
    allow create, read, update: if isTeacher() || hasStudentSession(studentId);
    allow delete: if isTeacher();
  }
}
match /deletedStudentIdentities/{studentId} {
  allow read: if signedIn();
  allow create, update, delete: if isTeacher();
}
```
**Lưu ý:** giữ nguyên các rule `teachers/{uid}` chỉ cho chủ tài khoản đọc và cấm client tự tạo quyền giáo viên. Nếu rules dự án có các collection khác, không xóa chúng; hợp nhất các khối trên vào rules hiện tại rồi Publish. Không công khai quyền `list` của `studentCodes`.

### Đồng bộ ngoại tuyến
- Khi học sinh đã xác thực mã trên thiết bị, tiến trình tiếp tục được lưu vào `localStorage`.
- Nếu lưu lên Firestore thất bại, website giữ tiến trình cục bộ và tự thử đồng bộ lại khi trình duyệt có mạng.
- Lần xác thực mã trên thiết bị mới cần có mạng để tải mã/hồ sơ từ Firebase; thiết bị đã xác thực trước đó có thể dùng bản xác thực đã cache để tiếp tục ngoại tuyến.
