<!-- Written by generate.js. Change describe.js instead of this file. -->
# Notification database

Messages to users. Owned by the `notification` service, which gets its work from the other services.

Database `peek_erp_notification`, schema `public`, 5 tables. [Back to the overview](README.md)

- **→** link enforced by the database (solid line) · **⇢** link kept correct by the app only (dashed line)
- Diagrams show keys and main columns; the tables below them show everything.

| Area | Tables |
|---|---|
| [Events and messages](#events-and-messages) | [notification_templates](#notification_templates), [notification_events](#notification_events), [push_notifications](#push_notifications), [email_notifications](#email_notifications), [sms_notifications](#sms_notifications) |

## Events and messages

Something happens (event), a template gives the text, and one message per person and channel is sent.

```mermaid
erDiagram
  notification_templates {
    uuid uuid PK
    varchar name UK
    enum type
  }
  notification_templates |o--o{ notification_events : "template_id"
  notification_events {
    uuid uuid PK
    varchar event_type
    uuid template_id FK
    enum actor_type
  }
  notification_events ||--o{ push_notifications : "event_id"
  push_notifications {
    uuid uuid PK
    uuid event_id FK
    enum status
  }
  notification_events ||--o{ email_notifications : "event_id"
  email_notifications {
    uuid uuid PK
    uuid event_id FK
    enum status
  }
  notification_events ||--o{ sms_notifications : "event_id"
  sms_notifications {
    uuid uuid PK
    uuid event_id FK
    enum status
  }
```

#### notification_templates

Texts with placeholders.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `name` | varchar(255) | yes | unique | Name |
| `type` | enum | yes |  | Channel: `email`, `sms`, `push` |
| `subject_template` | varchar(255) |  |  | Subject |
| `body_template` | text | yes |  | Text |

Standard columns: `created_at`, `updated_at`

Indexes: unique `(name)`

#### notification_events

Something that people should know about.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `notification_id` | varchar(50) | yes |  | Readable number |
| `event_type` | varchar(100) | yes |  | What happened |
| `template_id` | uuid |  | → [notification_templates](#notification_templates), emptied when it is deleted | The text |
| `actor_id` | uuid |  |  | Who caused it |
| `actor_type` | enum | yes |  | Kind of sender: `user`, `system`, `admin`, `service` |
| `context` | json | yes |  | Values for the placeholders |
| `processed_at` | timestamptz |  |  | When messages were made |

Standard columns: `created_at`, `deleted_at`

Indexes: `(event_type)` · `(notification_id)` · `(processed_at)`

#### push_notifications

Messages in the app (the bell).

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `notification_id` | varchar(50) | yes | unique | Readable number |
| `event_id` | uuid | yes | → [notification_events](#notification_events), blocks deleting | The event that caused it |
| `user_id` | uuid | yes | ⇢ [users](core-system.md#users) | The user |
| `device_token` | varchar(255) | yes |  | Receiving device |
| `title` | varchar(255) | yes |  | Title |
| `body` | text | yes |  | Text |
| `data` | json |  |  | Extra details, such as a link |
| `status` | enum | yes |  | Present state: `pending`, `sent`, `delivered`, `failed`, `read` |
| `provider_id` | varchar(100) |  |  | Number given by the sending service |
| `attempt_count` | integer |  |  | How often sending was tried |
| `last_attempt_at` | timestamptz |  |  | Last attempt |
| `next_retry_at` | timestamptz |  |  | When it is tried again |
| `delivered_at` | timestamptz |  |  | When it arrived |
| `read_at` | timestamptz |  |  | When it was read |
| `error` | text |  |  | Error message of the last attempt |

Standard columns: `created_at`, `updated_at`, `deleted_at`

Indexes: `(created_at)` · `(device_token)` · unique `(notification_id)` · `(notification_id)` · `(notification_id, event_id)` · `(status)` · `(user_id)` · `(user_id, status)`

#### email_notifications

Emails.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `notification_id` | varchar(50) | yes | unique | Readable number |
| `event_id` | uuid | yes | → [notification_events](#notification_events), blocks deleting | The event that caused it |
| `user_id` | uuid | yes | ⇢ [users](core-system.md#users) | The user |
| `to_email` | varchar(255) | yes |  | Receiver |
| `from_email` | varchar(255) | yes |  | Sender |
| `subject` | varchar(255) | yes |  | Subject |
| `html_body_name` | varchar(255) |  |  | Name of the layout |
| `text_body` | text | yes |  | Text |
| `status` | enum | yes |  | Present state: `pending`, `sent`, `delivered`, `opened`, `clicked`, `bounced`, `failed` |
| `provider_message_id` | varchar(100) |  |  | Number given by the sending service |
| `attempt_count` | integer |  |  | How often sending was tried |
| `last_attempt_at` | timestamptz |  |  | Last attempt |
| `delivered_at` | timestamptz |  |  | When it arrived |
| `opened_at` | timestamptz |  |  | When it was opened |
| `clicked_at` | timestamptz |  |  | When a link was used |
| `bounce_reason` | text |  |  | Why it came back |
| `error` | text |  |  | Error message of the last attempt |

Standard columns: `created_at`, `updated_at`, `deleted_at`

Indexes: `(created_at)` · unique `(notification_id)` · `(notification_id)` · `(notification_id, event_id)` · `(status)` · `(to_email)` · `(user_id)` · `(user_id, status)`

#### sms_notifications

Text messages.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `notification_id` | varchar(50) | yes | unique | Readable number |
| `event_id` | uuid | yes | → [notification_events](#notification_events), blocks deleting | The event that caused it |
| `user_id` | uuid | yes | ⇢ [users](core-system.md#users) | The user |
| `phone_number` | varchar(255) | yes |  | Receiver |
| `body` | text | yes |  | Text |
| `status` | enum | yes |  | Present state: `pending`, `sent`, `delivered`, `failed` |
| `provider_message_id` | varchar(100) |  |  | Number given by the sending service |
| `attempt_count` | integer |  |  | How often sending was tried |
| `last_attempt_at` | timestamptz |  |  | Last attempt |
| `next_retry_at` | timestamptz |  |  | When it is tried again |
| `delivered_at` | timestamptz |  |  | When it arrived |
| `error` | text |  |  | Error message of the last attempt |
| `segments` | integer |  |  | Number of parts |
| `cost` | numeric(10,4) |  |  | Cost |

Standard columns: `created_at`, `updated_at`, `deleted_at`

Indexes: `(created_at)` · unique `(notification_id)` · `(notification_id)` · `(notification_id, event_id)` · `(phone_number)` · `(status)` · `(user_id, status)`
