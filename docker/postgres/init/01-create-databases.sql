-- Runs once, on first start of a fresh postgres volume.
-- One database per backend service (same layout as backend branch fea-specific_api).
CREATE DATABASE peek_erp_core_system;
CREATE DATABASE peek_erp_core_business;
CREATE DATABASE peek_erp_notification;
