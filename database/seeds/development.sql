-- Safe development seed: creates roles only.
-- No users, passwords, submissions, credentials, or private data are included.
INSERT INTO roles (name)
VALUES ('admin'), ('member')
ON DUPLICATE KEY UPDATE name = VALUES(name);
