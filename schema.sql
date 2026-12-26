USE velvet_salon;

DROP TABLE IF EXISTS appointments, staff, services, users;

CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('customer', 'admin') NOT NULL DEFAULT 'customer',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE services (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  category ENUM('Hair', 'Skin', 'Nails', 'Bridal') NOT NULL,
  description TEXT,
  duration_min INT NOT NULL,
  price INT NOT NULL,
  icon VARCHAR(20) DEFAULT 'sparkle',
  active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE staff (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  role VARCHAR(100) NOT NULL,
  rating DECIMAL(2,1) DEFAULT NULL,
  skills VARCHAR(255) DEFAULT '',
  working_days VARCHAR(20) NOT NULL DEFAULT '0,1,2,3,4,5'
);

CREATE TABLE appointments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  service_id INT NOT NULL,
  staff_id INT NULL,
  appointment_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  status ENUM('Pending', 'Confirmed', 'Completed', 'Cancelled') NOT NULL DEFAULT 'Confirmed',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (service_id) REFERENCES services(id),
  FOREIGN KEY (staff_id) REFERENCES staff(id) ON DELETE SET NULL
);

INSERT INTO services (name, category, description, duration_min, price, icon, active) VALUES
('Haircut & Styling', 'Hair', 'Wash, precision cut and blow-dry finish.', 45, 800, 'scissors', TRUE),
('Hair Colour', 'Hair', 'Global colour or root touch-up with premium dyes.', 120, 3500, 'drop', TRUE),
('Keratin Treatment', 'Hair', 'Smooth, frizz-free hair that lasts up to 4 months.', 180, 6500, 'wind', TRUE),
('Glow Facial', 'Skin', 'Deep cleanse, exfoliation and hydrating mask.', 60, 1500, 'sparkle', TRUE),
('Mani & Pedi', 'Nails', 'Shaping, cuticle care, massage and polish.', 75, 1200, 'hand', TRUE),
('Bridal Makeup', 'Bridal', 'HD makeup, hairstyling and draping for your big day.', 180, 15000, 'sparkle', FALSE);

INSERT INTO staff (name, role, rating, skills, working_days) VALUES
('Sita Gurung', 'Senior stylist', 4.9, 'Cuts,Styling,Bridal hair', '0,1,2,3,4,5'),
('Anish Maharjan', 'Colour expert', 4.8, 'Colour,Keratin,Highlights', '0,1,2,4,5'),
('Pooja Tamang', 'Nail & skin specialist', 4.7, 'Facials,Mani & Pedi', '0,1,3,4,5');
