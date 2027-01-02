-- Staff role, link stylists to logins, No-show status
ALTER TABLE users
  MODIFY role ENUM('customer', 'staff', 'admin') NOT NULL DEFAULT 'customer';

ALTER TABLE staff
  ADD COLUMN user_id INT NULL UNIQUE,
  ADD CONSTRAINT fk_staff_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE appointments
  MODIFY status ENUM('Pending', 'Confirmed', 'Completed', 'Cancelled', 'No-show') NOT NULL DEFAULT 'Confirmed';
  