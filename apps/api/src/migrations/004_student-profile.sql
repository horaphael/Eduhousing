-- Up Migration

ALTER TABLE users
  ADD COLUMN institution text,
  ADD COLUMN study_field text,
  ADD COLUMN arrival_date date,
  ADD COLUMN departure_date date,
  ADD CONSTRAINT users_stay_dates_order
    CHECK (departure_date IS NULL OR arrival_date IS NULL OR departure_date >= arrival_date);