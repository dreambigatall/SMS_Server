# Postman Testing Guide

Base URL from `.env`:
`http://localhost:3001/api`

## Common headers

- JSON requests: `Content-Type: application/json`
- JWT protected endpoints: `Authorization: Bearer {{accessToken}}`
- Platform-admin (`/schools` except `POST`): `x-platform-admin-key: {{platformAdminKey}}`

Only **`POST /schools`** is public. Every other **`/schools/*`** route requires the platform admin key (same header as status approval).

## Suggested Postman environment variables

- `baseUrl` = `http://localhost:3001/api`
- `platformAdminKey` = value of `PLATFORM_ADMIN_KEY` in `.env`
- `accessToken` = set after login
- `schoolId` = set after school registration
- `ownerUserId` = set after school registration
- `superAdminRoleId` = set after school registration
- `inviteCode` = set after invite code generation
- `inviteCodeId` = set after invite code generation
- `pendingUserId` = set after register-with-code
- `studentId` = set after student create
- `roleId` = set after role create

## Endpoint summary (matches current controllers)

| Method | Path | Auth |
|--------|------|------|
| `GET` | `/` | none |
| `POST` | `/schools` | none (public signup) |
| `GET` | `/schools` | `x-platform-admin-key` |
| `GET` | `/schools/:id` | `x-platform-admin-key` |
| `PATCH` | `/schools/:id` | `x-platform-admin-key` |
| `PATCH` | `/schools/:id/status` | `x-platform-admin-key` |
| `DELETE` | `/schools/:id` | `x-platform-admin-key` |
| `POST` | `/auth/login` | none |
| `POST` | `/auth/register-with-code` | none |
| `POST` | `/roles` | JWT + `manage_roles` (class-level) |
| `GET` | `/roles` | JWT + `manage_roles` |
| `GET` | `/roles/:id` | JWT + `manage_roles` |
| `PATCH` | `/roles/:id` | JWT + `manage_roles` |
| `PATCH` | `/roles/:id/permissions` | JWT + `manage_roles` |
| `DELETE` | `/roles/:id` | JWT + `manage_roles` |
| `POST` | `/students` | JWT + `create_student` |
| `GET` | `/students` | JWT + `view_students` |
| `GET` | `/students/:id` | JWT + `view_students` |
| `PATCH` | `/students/:id` | JWT + `edit_students` |
| `DELETE` | `/students/:id` | JWT + `delete_students` |
| `POST` | `/invite-codes/generate` | JWT + `generate_invite_codes` |
| `GET` | `/invite-codes` | JWT + `generate_invite_codes` |
| `GET` | `/invite-codes/:id` | JWT + `generate_invite_codes` |
| `PATCH` | `/invite-codes/:id` | JWT + `generate_invite_codes` |
| `DELETE` | `/invite-codes/:id` | JWT + `generate_invite_codes` |
| `GET` | `/users` | JWT + `approve_users` |
| `GET` | `/users/pending` | JWT + `approve_users` |
| `GET` | `/users/:id` | JWT + `approve_users` |
| `PATCH` | `/users/:id` | JWT + `approve_users` |
| `PATCH` | `/users/:id/staff-profile` | JWT + `approve_users` |
| `PATCH` | `/users/:id/parent-profile` | JWT + `approve_users` |

## 0) Health

### GET `/`

Request:
- `GET {{baseUrl}}/`

Expected:
- `200 OK`

## 1) Register a school

### POST `/schools`

This is the public signup flow. It creates:
- a `School` with status `PENDING`
- a `Super Admin` role with all seeded permissions
- an owner user with status `PENDING`

Request:
- `POST {{baseUrl}}/schools`

Body:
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

Expected:
- `201 Created`
- response includes `school.id`, `ownerUser.id`, `superAdminRole.id`

Save to env:
- `schoolId = response.school.id`
- `ownerUserId = response.ownerUser.id`
- `superAdminRoleId = response.superAdminRole.id`

Negative tests:
- duplicate `schoolCode` -> `409 Conflict`
- duplicate `contactEmail` -> `409 Conflict`

## 2) Platform-admin: `/schools` (everything except `POST`)

Add header on **every** request in this section:

- `x-platform-admin-key: {{platformAdminKey}}`

### PATCH `/schools/:id/status`

Approves the school and activates the owner user (when `ownerUserId` is set).

Request:
- `PATCH {{baseUrl}}/schools/{{schoolId}}/status`

Body:
```json
{ "status": "ACTIVE" }
```

Expected:
- `200 OK`
```json
{ "schoolId": "...", "status": "ACTIVE" }
```

Negative tests:
- missing `x-platform-admin-key` -> `403 Forbidden`
- wrong key -> `403 Forbidden`

### GET `/schools`

Request:
- `GET {{baseUrl}}/schools`
- Header: `x-platform-admin-key: {{platformAdminKey}}`

Expected:
- `200 OK`

### GET `/schools/:id`

Request:
- `GET {{baseUrl}}/schools/{{schoolId}}`
- Header: `x-platform-admin-key: {{platformAdminKey}}`

Expected:
- `200 OK`

### PATCH `/schools/:id`

Request:
- `PATCH {{baseUrl}}/schools/{{schoolId}}`
- Header: `x-platform-admin-key: {{platformAdminKey}}`

Body:
```json
{
  "schoolName": "Demo School Updated",
  "schoolCode": "DEMO-100",
  "contactEmail": "principal@demo.com"
}
```

Expected:
- `200 OK`

### DELETE `/schools/:id`

Request:
- `DELETE {{baseUrl}}/schools/{{schoolId}}`
- Header: `x-platform-admin-key: {{platformAdminKey}}`

Expected:
- `200 OK`
```json
{ "deleted": true }
```

Use delete only on throwaway data.

## 3) Login

### POST `/auth/login`

Checks:
- email/password
- `user.status === ACTIVE`
- `school.status === ACTIVE`

Request:
- `POST {{baseUrl}}/auth/login`

Body:
```json
{
  "email": "principal@demo.com",
  "password": "Password123"
}
```

Expected:
- `201 Created`
- response includes `accessToken`
- response includes `user.permissions`

Save to env:
- `accessToken = response.accessToken`

Negative tests:
- wrong password -> `401 Unauthorized`
- school still `PENDING` -> `401 Unauthorized`
- user still `PENDING` -> `401 Unauthorized`

## 4) Roles

All `/roles` endpoints require:
- `Authorization: Bearer {{accessToken}}`
- permission `manage_roles`

### POST `/roles`

Request:
- `POST {{baseUrl}}/roles`

Body:
```json
{
  "name": "Math Teacher",
  "description": "Can view students and edit grades",
  "permissionIds": [
    "PUT_A_REAL_PERMISSION_UUID_HERE"
  ]
}
```

Expected:
- `201 Created`

Save to env:
- `roleId = response.id`

Negative tests:
- empty `permissionIds` -> `400 Bad Request`
- duplicate role name in same school -> `409 Conflict`
- missing JWT -> `401 Unauthorized`
- missing `manage_roles` -> `403 Forbidden`

### GET `/roles`

Request:
- `GET {{baseUrl}}/roles`

Expected:
- `200 OK`

### GET `/roles/:id`

Request:
- `GET {{baseUrl}}/roles/{{roleId}}`

Expected:
- `200 OK`

### PATCH `/roles/:id`

Request:
- `PATCH {{baseUrl}}/roles/{{roleId}}`

Body:
```json
{
  "description": "Updated description",
  "permissionIds": [
    "PUT_A_REAL_PERMISSION_UUID_HERE"
  ]
}
```

Expected:
- `200 OK`

### PATCH `/roles/:id/permissions`

Request:
- `PATCH {{baseUrl}}/roles/{{roleId}}/permissions`

Body:
```json
{
  "permissionIds": [
    "PUT_A_REAL_PERMISSION_UUID_HERE"
  ]
}
```

Expected:
- `200 OK`

### DELETE `/roles/:id`

Request:
- `DELETE {{baseUrl}}/roles/{{roleId}}`

Expected:
- `200 OK`
```json
{ "deleted": true }
```

## 5) Students

All `/students` endpoints require JWT.

Permission map:
- `GET /students` -> `view_students`
- `GET /students/:id` -> `view_students`
- `POST /students` -> `create_student`
- `PATCH /students/:id` -> `edit_students`
- `DELETE /students/:id` -> `delete_students`

### POST `/students`

Request:
- `POST {{baseUrl}}/students`

Body:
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

Expected:
- `201 Created`

Save to env:
- `studentId = response.id`

Negative tests:
- duplicate `admissionNumber` in the same school -> `409 Conflict`
- missing JWT -> `401 Unauthorized`
- missing required permission -> `403 Forbidden`

### GET `/students`

Request:
- `GET {{baseUrl}}/students`

Expected:
- `200 OK`

### GET `/students/:id`

Request:
- `GET {{baseUrl}}/students/{{studentId}}`

Expected:
- `200 OK`

### PATCH `/students/:id`

Request:
- `PATCH {{baseUrl}}/students/{{studentId}}`

Body:
```json
{
  "firstName": "Anna Updated",
  "admissionNumber": "STU-2026-001"
}
```

Expected:
- `200 OK`

### DELETE `/students/:id`

Requires `delete_students` (separate from `edit_students`).

Request:
- `DELETE {{baseUrl}}/students/{{studentId}}`

Expected:
- `200 OK` — soft delete when the student has no academic history
```json
{ "deleted": true }
```
- `400` — `DEPENDENCY_EXISTS` when enrollments, attendance, gradebook, exam scores, or published report cards exist

## 6) Invite codes

All `/invite-codes` endpoints require:
- `Authorization: Bearer {{accessToken}}`
- permission `generate_invite_codes`

### POST `/invite-codes/generate`

`roleId` is the role **assigned to the person who redeems the code** (the invitee), not the inviter’s role. For realistic flows, use a dedicated teacher/parent role id after `POST /roles`; the examples below use `{{superAdminRoleId}}` only for quick smoke tests.

Staff invite example:
```json
{
  "roleId": "{{superAdminRoleId}}",
  "profileType": "STAFF",
  "maxUses": 1
}
```

Parent invite example:
```json
{
  "roleId": "{{superAdminRoleId}}",
  "profileType": "PARENT",
  "maxUses": 1,
  "linkedStudentId": "{{studentId}}"
}
```

Expected:
- `201 Created`
- response includes `id` and `code`

Save to env:
- `inviteCodeId = response.id`
- `inviteCode = response.code`

Negative tests:
- `PARENT` without `linkedStudentId` -> `400 Bad Request`
- `STAFF` with `linkedStudentId` -> `400 Bad Request`
- missing JWT -> `401 Unauthorized`
- missing permission -> `403 Forbidden`

### GET `/invite-codes`

Request:
- `GET {{baseUrl}}/invite-codes`

Expected:
- `200 OK`

### GET `/invite-codes/:id`

Request:
- `GET {{baseUrl}}/invite-codes/{{inviteCodeId}}`

Expected:
- `200 OK`

### PATCH `/invite-codes/:id`

Request:
- `PATCH {{baseUrl}}/invite-codes/{{inviteCodeId}}`

Body example:
```json
{
  "maxUses": 2
}
```

Parent update example:
```json
{
  "profileType": "PARENT",
  "linkedStudentId": "{{studentId}}"
}
```

Negative tests:
- set `maxUses` lower than current `usesCount` -> `400 Bad Request`
- `PARENT` without `linkedStudentId` -> `400 Bad Request`
- `STAFF` with `linkedStudentId` -> `400 Bad Request`

### DELETE `/invite-codes/:id`

Request:
- `DELETE {{baseUrl}}/invite-codes/{{inviteCodeId}}`

Expected:
- `200 OK`
```json
{ "deleted": true }
```

## 7) Register with code

### POST `/auth/register-with-code`

This is public. It creates:
- a pending `User`
- a profile based on the invite type
- `inviteCode.usesCount += 1`

Staff example:
```json
{
  "inviteCode": "{{inviteCode}}",
  "email": "teacher1@demo.com",
  "password": "Password123",
  "firstName": "Sarah",
  "lastName": "Teacher"
}
```

Parent example:
```json
{
  "inviteCode": "{{inviteCode}}",
  "email": "parent1@demo.com",
  "password": "Password123",
  "firstName": "Mary",
  "lastName": "Parent"
}
```

Expected:
- `201 Created`
- response includes `user.id`
- response includes updated `inviteCode.usesCount`

Save to env:
- `pendingUserId = response.user.id`

Negative tests:
- invalid code -> `404 Not Found`
- expired code -> `400 Bad Request`
- already used code -> `400 Bad Request`
- duplicate email -> `409 Conflict`

## 8) User approvals and profiles

All `/users` endpoints require:
- `Authorization: Bearer {{accessToken}}`
- permission `approve_users`

### GET `/users`

Optional query params (see `PaginationQueryDto`):
- `page` (default `1`)
- `limit` (default `20`, max `100`)
- `search` (matches first name, last name, or email, case-insensitive)
- `status` (filters `user.status`)
- `sortBy` (optional; passed to TypeORM `orderBy` on the `user` alias, e.g. `user.email`, `user.updatedAt`. If omitted, the API sorts by **`user.createdAt`**.)
- `sortOrder` (`ASC` or `DESC`, default `DESC` — so newest-first when using the default `createdAt` sort)

Example:
- `GET {{baseUrl}}/users?page=1&limit=10&search=sarah&status=PENDING`

Expected:
- `200 OK` with paginated body:
```json
{
  "data": [ { "id": "...", "email": "...", "...": "..." } ],
  "meta": {
    "page": 1,
    "limit": 10,
    "total": 0,
    "totalPages": 0,
    "hasNext": false,
    "hasPrev": false
  }
}
```

### GET `/users/pending`

Same pagination query params as `GET /users` (`page`, `limit`, `sortBy`, `sortOrder`). Default ordering is **`user.createdAt`** with **`sortOrder` DESC** when `sortBy` is omitted. Results are always users with status `PENDING` in your school; `search` / `status` filters are not applied in the pending query.

Example:
- `GET {{baseUrl}}/users/pending?page=1&limit=10`

Expected:
- `200 OK` with the same `{ data, meta }` shape as `GET /users`

### GET `/users/:id`

Request:
- `GET {{baseUrl}}/users/{{pendingUserId}}`

Expected:
- `200 OK`
- should not include `passwordHash`

### PATCH `/users/:id`

Request:
- `PATCH {{baseUrl}}/users/{{pendingUserId}}`

Body:
```json
{ "status": "ACTIVE" }
```

Expected:
- `200 OK`
```json
{ "userId": "...", "status": "ACTIVE" }
```

### PATCH `/users/:id/staff-profile`

Request:
- `PATCH {{baseUrl}}/users/{{pendingUserId}}/staff-profile`

Body:
```json
{
  "employeeId": "EMP-1001",
  "department": "Mathematics",
  "designation": "Teacher",
  "joiningDate": "2026-04-30",
  "salaryGrade": "G5"
}
```

Expected:
- `200 OK`

### PATCH `/users/:id/parent-profile`

Request:
- `PATCH {{baseUrl}}/users/{{pendingUserId}}/parent-profile`

Body:
```json
{
  "occupation": "Engineer",
  "homeAddress": "123 Main Street",
  "nationalId": "A123456789"
}
```

Expected:
- `200 OK`

## Suggested manual test order

Use this order in Postman:

1. `POST /schools`
2. `PATCH /schools/:id/status` (include `x-platform-admin-key`)
3. `POST /auth/login`
4. `POST /students`
5. `POST /invite-codes/generate`
6. `POST /auth/register-with-code`
7. `GET /users/pending`
8. `PATCH /users/:id`
9. optional profile update endpoints
10. optional role/invite-code/student read-update-delete checks

## Important manual-test notes

- The owner user starts as `PENDING`, so login will fail until `PATCH /schools/:id/status` sets the school to `ACTIVE` (and activates the owner).
- Only **`POST /schools`** is public. **`GET` / `PATCH` / `DELETE` on `/schools` and `/schools/:id`** all require **`x-platform-admin-key`** matching `PLATFORM_ADMIN_KEY`.
- `GET /users` and `GET /users/pending` return **`{ data, meta }`** pagination, not a bare array. Without `sortBy`, both order by **`createdAt`** (newest first when `sortOrder` is omitted, default **`DESC`**).
- Invite-code **list, get, patch, and delete** are implemented and scoped to the JWT user’s school; all use permission **`generate_invite_codes`**.
