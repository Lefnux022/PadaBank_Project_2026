-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Εξυπηρετητής: 127.0.0.1
-- Χρόνος δημιουργίας: 28 Μάη 2026 στις 14:29:42
-- Έκδοση διακομιστή: 10.4.32-MariaDB
-- Έκδοση PHP: 8.0.30

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Βάση δεδομένων: `padabank_db`
--

-- --------------------------------------------------------

--
-- Δομή πίνακα για τον πίνακα `installments`
--

CREATE TABLE `installments` (
  `id` int(11) NOT NULL,
  `loan_id` varchar(50) NOT NULL,
  `installment_number` int(11) NOT NULL,
  `due_date` timestamp NULL DEFAULT NULL,
  `amount` decimal(15,2) NOT NULL,
  `status` varchar(20) DEFAULT 'unpaid',
  `payment_date` timestamp NULL DEFAULT NULL,
  `was_overdue` tinyint(1) DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Δομή πίνακα για τον πίνακα `loans`
--

CREATE TABLE `loans` (
  `id` varchar(50) NOT NULL,
  `code` varchar(50) NOT NULL,
  `user_id` varchar(50) NOT NULL,
  `user_code` varchar(50) DEFAULT NULL,
  `user_tax_id` varchar(20) DEFAULT NULL,
  `amount` decimal(15,2) NOT NULL,
  `months` int(11) NOT NULL,
  `type` varchar(50) DEFAULT NULL,
  `justification` text DEFAULT NULL,
  `pd` decimal(5,4) NOT NULL DEFAULT 0.0000,
  `lgd` decimal(5,4) NOT NULL DEFAULT 0.0000,
  `el` decimal(15,2) NOT NULL DEFAULT 0.00,
  `status` varchar(50) NOT NULL DEFAULT 'pending',
  `application_date` timestamp NOT NULL DEFAULT current_timestamp(),
  `assigned_admin_id` varchar(50) DEFAULT NULL,
  `data_verified` tinyint(1) DEFAULT 0,
  `teiresias_clean` tinyint(1) DEFAULT 0,
  `correction_attempts` int(11) DEFAULT 0,
  `rejection_reason` text DEFAULT NULL,
  `approval_date` timestamp NULL DEFAULT NULL,
  `admin_signature` text DEFAULT NULL,
  `paid_installments` int(11) DEFAULT 0,
  `payoff_date` timestamp NULL DEFAULT NULL,
  `acknowledged_payoff` tinyint(1) DEFAULT 0,
  `first_name` varchar(100) DEFAULT NULL,
  `last_name` varchar(100) DEFAULT NULL,
  `tax_id` varchar(20) DEFAULT NULL,
  `phone` varchar(20) DEFAULT NULL,
  `address` varchar(255) DEFAULT NULL,
  `job` varchar(100) DEFAULT NULL,
  `income` decimal(15,2) NOT NULL DEFAULT 0.00,
  `id_type` varchar(50) DEFAULT NULL,
  `id_number` varchar(50) DEFAULT NULL,
  `id_date` varchar(20) DEFAULT NULL,
  `id_expiry` varchar(20) DEFAULT NULL,
  `id_authority` varchar(100) DEFAULT NULL,
  `birth_date` varchar(20) DEFAULT NULL,
  `signature` text DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Δομή πίνακα για τον πίνακα `notifications`
--

CREATE TABLE `notifications` (
  `id` bigint(20) NOT NULL,
  `user_id` varchar(50) NOT NULL,
  `message` text NOT NULL,
  `type` varchar(50) NOT NULL DEFAULT 'normal',
  `is_read` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Δομή πίνακα για τον πίνακα `payment_history`
--

CREATE TABLE `payment_history` (
  `id` int(11) NOT NULL,
  `loan_id` varchar(50) NOT NULL,
  `payment_date` timestamp NOT NULL DEFAULT current_timestamp(),
  `installments_count` int(11) NOT NULL,
  `was_overdue` tinyint(1) DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Δομή πίνακα για τον πίνακα `pending_profile_updates`
--

CREATE TABLE `pending_profile_updates` (
  `user_id` varchar(50) NOT NULL,
  `first_name` varchar(100) DEFAULT NULL,
  `last_name` varchar(100) DEFAULT NULL,
  `tax_id` varchar(20) DEFAULT NULL,
  `birth_date` varchar(20) DEFAULT NULL,
  `id_number` varchar(50) DEFAULT NULL,
  `id_authority` varchar(100) DEFAULT NULL,
  `id_date` varchar(20) DEFAULT NULL,
  `id_expiry` varchar(20) DEFAULT NULL,
  `address` varchar(255) DEFAULT NULL,
  `phone` varchar(20) DEFAULT NULL,
  `job` varchar(100) DEFAULT NULL,
  `income` decimal(15,2) NOT NULL DEFAULT 0.00,
  `status` varchar(20) DEFAULT 'pending',
  `data_verified` tinyint(1) DEFAULT 0,
  `request_date` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Δομή πίνακα για τον πίνακα `profile_update_history`
--

CREATE TABLE `profile_update_history` (
  `id` int(11) NOT NULL,
  `user_id` varchar(50) NOT NULL,
  `action_type` varchar(50) DEFAULT NULL,
  `reason` varchar(255) DEFAULT NULL,
  `action_date` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Δομή πίνακα για τον πίνακα `teiresias`
--

CREATE TABLE `teiresias` (
  `tax_id` varchar(20) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Δομή πίνακα για τον πίνακα `users`
--

CREATE TABLE `users` (
  `id` varchar(50) NOT NULL,
  `client_code` varchar(50) DEFAULT NULL,
  `username` varchar(50) NOT NULL,
  `password` varchar(255) NOT NULL,
  `email` varchar(100) DEFAULT NULL,
  `first_name` varchar(100) DEFAULT NULL,
  `last_name` varchar(100) DEFAULT NULL,
  `tax_id` varchar(20) DEFAULT NULL,
  `role` varchar(20) NOT NULL DEFAULT 'user',
  `phone` varchar(20) DEFAULT NULL,
  `address` varchar(255) DEFAULT NULL,
  `job` varchar(100) DEFAULT NULL,
  `income` decimal(15,2) NOT NULL DEFAULT 0.00,
  `id_type` varchar(50) DEFAULT 'identity',
  `id_number` varchar(50) DEFAULT NULL,
  `id_date` varchar(20) DEFAULT NULL,
  `id_expiry` varchar(20) DEFAULT NULL,
  `id_authority` varchar(100) DEFAULT NULL,
  `birth_date` varchar(20) DEFAULT NULL,
  `signature` text DEFAULT NULL,
  `specialty` varchar(100) DEFAULT NULL,
  `assigned_admin_id` varchar(50) DEFAULT NULL,
  `registration_date` timestamp NOT NULL DEFAULT current_timestamp(),
  `last_profile_update_date` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Ευρετήρια για άχρηστους πίνακες
--

--
-- Ευρετήρια για πίνακα `installments`
--
ALTER TABLE `installments`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_loan_inst` (`loan_id`,`installment_number`);

--
-- Ευρετήρια για πίνακα `loans`
--
ALTER TABLE `loans`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `code` (`code`),
  ADD KEY `user_id` (`user_id`);

--
-- Ευρετήρια για πίνακα `notifications`
--
ALTER TABLE `notifications`
  ADD PRIMARY KEY (`id`),
  ADD KEY `user_id` (`user_id`);

--
-- Ευρετήρια για πίνακα `payment_history`
--
ALTER TABLE `payment_history`
  ADD PRIMARY KEY (`id`),
  ADD KEY `loan_id` (`loan_id`);

--
-- Ευρετήρια για πίνακα `pending_profile_updates`
--
ALTER TABLE `pending_profile_updates`
  ADD PRIMARY KEY (`user_id`);

--
-- Ευρετήρια για πίνακα `profile_update_history`
--
ALTER TABLE `profile_update_history`
  ADD PRIMARY KEY (`id`),
  ADD KEY `user_id` (`user_id`);

--
-- Ευρετήρια για πίνακα `teiresias`
--
ALTER TABLE `teiresias`
  ADD PRIMARY KEY (`tax_id`);

--
-- Ευρετήρια για πίνακα `users`
--
ALTER TABLE `users`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `username` (`username`),
  ADD UNIQUE KEY `tax_id` (`tax_id`);

--
-- AUTO_INCREMENT για άχρηστους πίνακες
--

--
-- AUTO_INCREMENT για πίνακα `installments`
--
ALTER TABLE `installments`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT για πίνακα `payment_history`
--
ALTER TABLE `payment_history`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=1426;

--
-- AUTO_INCREMENT για πίνακα `profile_update_history`
--
ALTER TABLE `profile_update_history`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

--
-- Περιορισμοί για άχρηστους πίνακες
--

--
-- Περιορισμοί για πίνακα `installments`
--
ALTER TABLE `installments`
  ADD CONSTRAINT `installments_ibfk_1` FOREIGN KEY (`loan_id`) REFERENCES `loans` (`id`) ON DELETE CASCADE;

--
-- Περιορισμοί για πίνακα `loans`
--
ALTER TABLE `loans`
  ADD CONSTRAINT `loans_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE;

--
-- Περιορισμοί για πίνακα `notifications`
--
ALTER TABLE `notifications`
  ADD CONSTRAINT `notifications_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE;

--
-- Περιορισμοί για πίνακα `payment_history`
--
ALTER TABLE `payment_history`
  ADD CONSTRAINT `payment_history_ibfk_1` FOREIGN KEY (`loan_id`) REFERENCES `loans` (`id`) ON DELETE CASCADE;

--
-- Περιορισμοί για πίνακα `pending_profile_updates`
--
ALTER TABLE `pending_profile_updates`
  ADD CONSTRAINT `pending_profile_updates_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE;

--
-- Περιορισμοί για πίνακα `profile_update_history`
--
ALTER TABLE `profile_update_history`
  ADD CONSTRAINT `profile_update_history_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE;
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
