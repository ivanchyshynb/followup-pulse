CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE applications
(
    id                UUID PRIMARY KEY      DEFAULT gen_random_uuid(),
    company           VARCHAR(160) NOT NULL,
    role              VARCHAR(160) NOT NULL,
    stage             VARCHAR(24)  NOT NULL CHECK (
        stage IN ('APPLIED', 'SCREEN', 'INTERVIEW', 'OFFER', 'REJECTED', 'WITHDRAWN', 'GHOSTED')
        ),
    next_follow_up_at TIMESTAMPTZ,
    notes_json        JSONB        NOT NULL DEFAULT '{}'::jsonb,
    version           BIGINT       NOT NULL DEFAULT 0,
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX idx_applications_due_active
    ON applications (next_follow_up_at)
    WHERE stage IN ('APPLIED', 'SCREEN', 'INTERVIEW', 'OFFER');

CREATE TABLE application_events
(
    id             UUID PRIMARY KEY     DEFAULT gen_random_uuid(),
    application_id UUID        NOT NULL REFERENCES applications (id) ON DELETE CASCADE,
    event_id       UUID        NOT NULL UNIQUE,
    from_stage     VARCHAR(24),
    to_stage       VARCHAR(24) NOT NULL,
    occurred_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_application_events_app_time
    ON application_events (application_id, occurred_at DESC);

CREATE TABLE outbox_events
(
    id           UUID PRIMARY KEY      DEFAULT gen_random_uuid(),
    aggregate_id UUID         NOT NULL,
    topic        VARCHAR(120) NOT NULL DEFAULT 'app.events',
    payload      JSONB        NOT NULL,
    status       VARCHAR(20)  NOT NULL DEFAULT 'PENDING' CHECK (
        status IN ('PENDING', 'PUBLISHED', 'FAILED')
        ),
    attempts     INT          NOT NULL DEFAULT 0,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
    published_at TIMESTAMPTZ
);

CREATE INDEX idx_outbox_pending
    ON outbox_events (created_at)
    WHERE status = 'PENDING';