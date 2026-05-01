# Postman Testing Guide (Phase 1–9)

Base URL (from your `.env`): `http://localhost:3001/api`

## Common headers

- **JSON requests**
  - `Content-Type: application/json`
- **JWT protected endpoints**
  - `Authorization: Bearer {{accessToken}}`
- **Platform approval endpoint**
  - `x-platform-admin-key: {{platformAdminKey}}`

## Suggested Postman environment variables

- `baseUrl` = `http://localhost:3001/api`
- `platformAdminKey` = value of `PLATFORM_ADMIN_KEY` in your `.env`
- `accessToken` = set after login
- `schoolId` = set after school registration
- `ownerUserId` = set after school registration
- `superAdminRoleId` = set after school registration
- `inviteCode` = set after invite code generation
- `pendingUserId` = set after register-with-code
- `roleId` = set after role create

---

## 0) Health (optional)

### GET `/`
**Request**
- `GET {{baseUrl}}/`

**Expected**
- `200 OK`

---

## 1) Phase 2 — Register a School (public)

### POST `/schools`
Creates:
- `School` (default `PENDING`)
- `Super Admin` role (all permissions)
- principal `User` (default `PENDING`)

**Request**
- `POST {{baseUrl}}/schools`

**Body**
```json
{
  "schoolName": "Demo School",
  "schoolCode": "DEMO-100",
  "contactEmail": "principal@demo.com",
  "ownerFirstName": "John",
  "ownerLastName": "Principal",
  "ownerPassword": "Password123"
}
```

**Expected**
- `201 Created`
- Response includes: `school.id`, `ownerUser.id`, `superAdminRole.id`

**Save to env**
- `schoolId` = `response.school.id`
- `ownerUserId` = `response.ownerUser.id`
- `superAdminRoleId` = `response.superAdminRole.id`

**Negative tests**
- Duplicate `schoolCode`:
  - reuse `schoolCode` above → expect `409 Conflict`
- Duplicate `contactEmail` (principal email):
  - reuse `contactEmail` above → expect `409 Conflict`

---

## 2) Phase 3 — Platform Approval (protected by platform admin key)

### PATCH `/schools/:id/status`
Activates:
- the `School`
- the school’s `ownerUser` (principal)

**Request**
- `PATCH {{baseUrl}}/schools/{{schoolId}}/status`
- Header: `x-platform-admin-key: {{platformAdminKey}}`

**Body**
```json
{ "status": "ACTIVE" }
```

**Expected**
- `200 OK`
```json
{ "schoolId": "...", "status": "ACTIVE" }
```

**Negative tests**
- Missing header `x-platform-admin-key` → `403 Forbidden`
- Wrong key → `403 Forbidden`

---

## 3) Phase 8 — Login (JWT)

### POST `/auth/login`
Checks:
- password
- `user.status === ACTIVE`
- `school.status === ACTIVE`
Then returns JWT with permissions.

**Request**
- `POST {{baseUrl}}/auth/login`

**Body**
```json
{
  "email": "principal@demo.com",
  "password": "Password123"
}
```

**Expected**
- `201 Created`
- Response includes `accessToken` and `user.permissions[]`

**Save to env**
- `accessToken` = `response.accessToken`

**Negative tests**
- Wrong password → `401 Unauthorized`
- If school still `PENDING` → `401 Unauthorized` (waiting for platform approval)
- If user still `PENDING` → `401 Unauthorized` (waiting for approval)

---

## 4) Phase 4 — Roles (JWT + `manage_roles`)

All `/roles` endpoints require:
- `Authorization: Bearer {{accessToken}}`
- Permission: `manage_roles`

### POST `/roles`
**Request**
- `POST {{baseUrl}}/roles`
- Header: `Authorization: Bearer {{accessToken}}`

**Body**
```json
{
  "name": "Math Teacher",
  "description": "Can view students and edit grades",
  "permissionIds": [
    "PUT_A_REAL_PERMISSION_UUID_HERE"
  ]
}
```

**How to get real permission IDs**
- Run your permission seed, then query DB `permissions` table (or add a permissions listing endpoint later).

**Expected**
- `201 Created`

**Save to env**
- `roleId` = `response.id`

**Negative tests**
- `permissionIds: []` → `400 Bad Request` (`permissionIds should not be empty`)
- Duplicate role name (same school) → `409 Conflict`
- Missing JWT → `401 Unauthorized`
- JWT without `manage_roles` → `403 Forbidden`

### GET `/roles`
**Request**
- `GET {{baseUrl}}/roles`

**Expected**
- `200 OK` (roles for your school)

### PATCH `/roles/:id`
**Request**
- `PATCH {{baseUrl}}/roles/{{roleId}}`

**Body (example)**
```json
{
  "description": "Updated description",
  "permissionIds": [
    "PUT_A_REAL_PERMISSION_UUID_HERE"
  ]
}
```

**Expected**
- `200 OK`

### PATCH `/roles/:id/permissions`
**Request**
- `PATCH {{baseUrl}}/roles/{{roleId}}/permissions`

**Body**
```json
{
  "permissionIds": [
    "PUT_A_REAL_PERMISSION_UUID_HERE"
  ]
}
```

**Expected**
- `200 OK`

### DELETE `/roles/:id`
**Request**
- `DELETE {{baseUrl}}/roles/{{roleId}}`

**Expected**
- `200 OK`
```json
{ "deleted": true }
```

---

## 5) Phase 5 — Invite Codes (JWT + `generate_invite_codes`)

### POST `/invite-codes/generate`
Requires:
- `Authorization: Bearer {{accessToken}}`
- Permission: `generate_invite_codes`

#### STAFF invite (success)
**Request**
- `POST {{baseUrl}}/invite-codes/generate`

**Body**
```json
{
  "roleId": "{{superAdminRoleId}}",
  "profileType": "STAFF",
  "maxUses": 1
}
```

**Expected**
- `201 Created`
- Response includes `code`

**Save to env**
- `inviteCode` = `response.code`

#### PARENT invite (must include linkedStudentId)
**Request**
- `POST {{baseUrl}}/invite-codes/generate`

**Body**
```json
{
  "roleId": "{{superAdminRoleId}}",
  "profileType": "PARENT",
  "maxUses": 1,
  "linkedStudentId": "PUT_A_REAL_STUDENT_UUID_HERE"
}
```

**Expected**
- `201 Created`

**Negative tests**
- `profileType: "PARENT"` without `linkedStudentId` → `400 Bad Request`
- `profileType: "STAFF"` with `linkedStudentId` → `400 Bad Request`
- Missing JWT → `401 Unauthorized`
- Missing permission → `403 Forbidden`

---

## 6) Phase 6 — Register With Code (public)

### POST `/auth/register-with-code`
Creates:
- `User` (default `PENDING`)
- profile based on invite code (`StaffProfile` or `ParentProfile`)
- consumes the invite code (`usesCount += 1`)

**Request**
- `POST {{baseUrl}}/auth/register-with-code`

**Body (STAFF example)**
```json
{
  "inviteCode": "{{inviteCode}}",
  "email": "teacher1@demo.com",
  "password": "Password123",
  "firstName": "Sarah",
  "lastName": "Teacher"
}
```

**Expected**
- `201 Created`
- Response includes `user.id` and `inviteCode.usesCount`

**Save to env**
- `pendingUserId` = `response.user.id`

**Negative tests**
- Invalid code → `404 Not Found`
- Expired code → `400 Bad Request`
- Already used (usesCount >= maxUses) → `400 Bad Request`
- Duplicate email → `409 Conflict`

---

## 7) Phase 7 — Approvals + Profiles (JWT + `approve_users`)

All `/users` endpoints require:
- `Authorization: Bearer {{accessToken}}`
- Permission: `approve_users`

### GET `/users/pending`
**Request**
- `GET {{baseUrl}}/users/pending`

**Expected**
- `200 OK`
- Should **NOT** include `passwordHash`

### PATCH `/users/:id` (approve user)
**Request**
- `PATCH {{baseUrl}}/users/{{pendingUserId}}`

**Body**
```json
{ "status": "ACTIVE" }
```

**Expected**
- `200 OK`
```json
{ "userId": "...", "status": "ACTIVE" }
```

### PATCH `/users/:id/staff-profile`
**Request**
- `PATCH {{baseUrl}}/users/{{pendingUserId}}/staff-profile`

**Body**
```json
{
  "employeeId": "EMP-1001",
  "department": "Mathematics",
  "designation": "Teacher",
  "joiningDate": "2026-04-30",
  "salaryGrade": "G5"
}
```

**Expected**
- `200 OK`

### PATCH `/users/:id/parent-profile`
**Request**
- `PATCH {{baseUrl}}/users/{{pendingUserId}}/parent-profile`

**Body**
```json
{
  "occupation": "Engineer",
  "homeAddress": "123 Main Street",
  "nationalId": "A123456789"
}
```

**Expected**
- `200 OK`

---

## 8) Phase 9 — Students (JWT + permissions)

### GET `/students` (JWT + `view_students`)
**Request**
- `GET {{baseUrl}}/students`
- Header: `Authorization: Bearer {{accessToken}}`

**Expected**
- `200 OK`

**Negative tests**
- Missing JWT → `401 Unauthorized`
- JWT missing `view_students` → `403 Forbidden`

### POST `/students` (JWT + `create_student`)
**Request**
- `POST {{baseUrl}}/students`
- Header: `Authorization: Bearer {{accessToken}}`

**Body**
```json
{
  "firstName": "Anna",
  "lastName": "Student",
  "admissionNumber": "STU-2026-001",
  "dateOfBirth": "2012-05-10",
  "gender": "Female",
  "enrollmentDate": "2026-04-30"
}
```

**Expected**
- `201 Created` (once you implement DB-backed student create in the service)

