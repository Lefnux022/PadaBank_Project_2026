# PADABank Loan Management System

## Περιγραφή Εφαρμογής

Το PADABank Loan Management System αποτελεί μια web εφαρμογή διαχείρισης αιτήσεων δανείων που επιτρέπει:
- Εγγραφή και σύνδεση πελατών.
- Εγγραφή και σύνδεση υπαλλήλων.
- Υποβολή αιτήσεων δανείου.
- Παρακολούθηση κατάστασης αιτήσεων.
- Έλεγχο πιστοληπτικής ικανότητας μέσω Τειρεσία.
- Έγκριση ή απόρριψη αιτήσεων.
- Υπολογισμό και παρουσίαση πλάνου αποπληρωμής δανείου.

# Τεχνολογίες που χρησιμοποιήθηκαν
Η διαδικτυακή εφαρμογή βασίζεται στις παρακάτω τεχνολογίες:
- HTML5
- CSS3
- JavaScript
- PHP
- MySQL
- Apache (XAMPP)
- Packet Tracer
- OSPF Routing Protocol

# Screenshots Εφαρμογής

## Κεντρική Σελίδα
![Main Page](Main%20Page.png)
## Σύνδεση Πελάτη
![Login Clients](Login%20Clients%20Page.png)
## Σύνδεση Υπαλλήλου
![Login Employee](Login%20Employee%20page.png)
## Δημιουργία Λογαριασμού Πελάτη
![Account Creation Client](Account%20Creation%20for%20Clients.png)
## Δημιουργία Λογαριασμού Υπαλλήλου
![Account Creation Employee](Account%20Creation%20for%20Employees.png)
## Authentication
![Authentication](Authentication.png)
## Υποβολή Αίτησης Δανείου
![Loan Application](Loan%20Application.png)
## Μετάβαση στην Αίτηση Δανείου
![Course To Loan Application](Course%20to%20Loan%20Application.png)
## Dashboard Πελάτη
![Client Dashboard](Client%20Dashboard%20-%20Active%20Request.png)
## Dashboard Υπαλλήλου
![Employee Dashboard](Employee%20Dashboard%20-%20Active%20Applications.png)
## Έλεγχος Τειρεσία
![Teiresias](Admin%20Dashboard%20-%20Teiresias.png)
## Επεξεργασία Αίτησης
![Loan Processing](Loan%20Processing.png)
## Διαδικασία Τελικής Απόφασης
![Procedure](Procedure%20of%20Last%20%20Decision.png)
## Τελική Έγκριση
![Last Approval](Last%20Approval.png)
## Χρονοδιάγραμμα Δόσεων
![Loan Installment](Loan%20intsallment%20Road%20Map.png)

# Βάση Δεδομένων
## Σύνδεση Βάσης Δεδομένων
![Database Connection](Database%20Connection.png)
## Σχήμα Βάσης Δεδομένων
![Database](Site's%20Data%20Base.png)


# JavaScript API Calls
![API Calls](JavaScript%20API%20Calls.png)

# Δικτυακή Υποδομή
## Τοπολογία
![Topology](Topology.png)
### Δίκτυα
| Network | Purpose |
|----------|----------|
| 192.168.1.0/24 | Client LAN |
| 192.168.2.0/24 | Admin & Server LAN |
| 10.0.12.0/30 | Router 1 ↔ Router 2 |
| 10.0.23.0/30 | Router 2 ↔ Router 3 |
| 10.0.34.0/30 | Router 3 ↔ Router 4 |
| 10.0.45.0/30 | Router 4 ↔ Router 5 |
| 10.0.51.0/30 | Router 5 ↔ Router 1 |

# OSPF Configuration Verification
## Router 1 OSPF Neighbors
![Router1 OSPF](Router%201%20OSPF.png)
## Router 1 Routing Table
![Router1 Route](Router%201%20IP%20ROUTE.png)
## Router 2 OSPF Neighbors
![Router2 OSPF](Router%202%20OSPF.png)
## Router 2 Routing Table
![Router2 Route](Router%202%20IP%20ROUTE.png)
## Router 3 OSPF Neighbors
![Router3 OSPF](Router%203%20OSPF.png)
## Router 3 Routing Table
![Router3 Route](Router%203%20IP%20ROUTE.png)
## Router 4 OSPF Neighbors
![Router4 OSPF](Router%204%20OSPF.png)
## Router 4 Routing Table
![Router4 Route](Router%204%20IP%20ROUTE.png)
## Router 5 OSPF Neighbors
![Router5 OSPF](Router%205%20OSPF.png)
## Router 5 Routing Table
![Router5 Route](Router%205%20IP%20ROUTE.png)

# Έλεγχοι Συνδεσιμότητας
## Ping Test
![Ping Test](Ping%20Test.png)

### Αποτελέσματα
- Επιτυχής επικοινωνία μεταξύ όλων των δικτύων.
- 0% packet loss.
- OSPF convergence επιτυχής.

## Tracert Test
![Tracert Test](Tracert%20Test.png)
### Διαδρομή Πακέτου
192.168.1.10 → Router 1 → Router 2 → Router 3 → 192.168.2.10
Το αποτέλεσμα επιβεβαιώνει ότι το OSPF επιλέγει τη βέλτιστη διαδρομή μεταξύ των δύο LAN δικτύων.

# Συμπέρασμα
Το έργο συνδυάζει:

- Ανάπτυξη Web Εφαρμογής (PHP/MySQL).
- Διαχείριση Τραπεζικών Δανείων.
- Έλεγχο Πιστοληπτικής Ικανότητας.
- Διαχείριση Βάσεων Δεδομένων.
- Δικτυακή Υποδομή με 5 Routers.
- Dynamic Routing μέσω OSPF.
- Έλεγχο συνδεσιμότητας με Ping και Tracert.
Το σύστημα παρέχει πλήρη προσομοίωση τραπεζικής διαδικασίας δανειοδότησης με ενσωματωμένη δικτυακή υποδομή.

# Πληροφορίες Εργασίας
- Πανεπιστήμιο:Πανεπιστήμιο Δυτικής Αττικής
- Είδος Σχολής: Πολυτεχνική 
- Τμήμα: Μηχανικής Βιομηχανικής Σχεδίασης και Παραγωγής
- Μάθημα: 6006 – Τεχνολογία Διαδικτύου στη Ψηφιακή Βιομηχανία
- Επιβλέπων: Καθηγητής: Δρ. Μιχαήλ Ξευγένης
- Μέλη Ομάδας: Ελευθέριος Μπαρέκος(23389033) / Ιωάννης Τσομαρίδης (23389221)

# Συμμετοχή Εργαλείων AI
Κατά τη διάρκεια της ανάπτυξης αυτού του έργου, χρησιμοποιήθηκαν ως υποστηρικτικές τεχνολογίες τα εργαλεία τεχνητής νοημοσύνης:
- Claude AI & Google Gemini για την:
- Δημιουργία και βελτιστοποίηση κώδικα.
- Database schema design assistance.
- SQL query development.
- Debugging and troubleshooting support.
Όλα τα παραγόμενα περιεχόμενα ελέγχθηκαν, επικυρώθηκαν, τροποποιήθηκαν και ενσωματώθηκαν από την ομάδα του έργου πριν συμπεριληφθούν στην τελική υλοποίηση.

# Copyright
© 2025 University of West Attica
Department of Industrial Design and Production Engineering
All rights reserved.