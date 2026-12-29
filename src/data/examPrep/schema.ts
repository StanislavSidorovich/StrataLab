// The made-up library the exam prep page (`#practice=exam`) works on: shelves, authors, books, members, loans,
// reviews and an empty log (what the triggers of section 7 write) in the schema `exam`. Written in T-SQL and run through the same translator as a T-SQL tab, so its IDENTITY
// columns, CHECKs and ON DELETE actions behave as the T-SQL tab makes them behave. Small on purpose: every table fits
// on one screen, so a learner can see what a query or a DELETE did. Our own data, not a course's. Two warts on purpose:
// loan 22 has loaned_at and returned_at the wrong way round (a task swaps them back), and loan 24 has no member (the member
// left and ON DELETE SET NULL kept the loan), so NOT IN over loans.member_id meets a NULL.

export const EXAM_SCHEMA = 'exam'

export const EXAM_TABLES = ['shelves', 'authors', 'books', 'members', 'loans', 'reviews', 'log'] as const
export type ExamTable = (typeof EXAM_TABLES)[number]

/**
 * Columns a Check does not compare. The log's ids are given in the order the rows reach it, and SQL Server does not say
 * in which order an INSERT … SELECT FROM inserted reads its rows (SQL Server 2025 wrote the three loans of task ex7-log-insert in
 * the reverse order): a trigger with a cursor and a set-based one are both right.
 */
export const EXAM_NOT_COMPARED: Partial<Record<ExamTable, string[]>> = { log: ['log_id'] }

/** Each table's columns, in order. tests/examPrep.test.ts keeps it equal to what the script makes. */
export const EXAM_COLUMNS: Record<ExamTable, string[]> = {
  shelves: ['shelf_id', 'label', 'floor_no'],
  authors: ['author_id', 'full_name', 'country'],
  books: ['book_id', 'title', 'author_id', 'shelf_id', 'genre', 'published_year', 'pages', 'price'],
  members: ['member_id', 'full_name', 'email', 'city', 'joined_on', 'referred_by'],
  loans: ['loan_id', 'book_id', 'member_id', 'loaned_at', 'due_on', 'returned_at', 'fine'],
  reviews: ['member_id', 'book_id', 'stars', 'reviewed_on'],
  log: ['log_id', 'event', 'book_id', 'member_id', 'note'],
}

/**
 * The whole library, as a SQL Server script. Keys: books → authors and books → shelves (NO ACTION); loans and reviews
 * → books (ON DELETE CASCADE); loans → members (ON DELETE SET NULL: the loan history stays); reviews → members
 * (NO ACTION). `referred_by` names another member but has no key: DuckDB cannot update a key column of a row that
 * other rows refer to, so neither a key on it nor a SET NULL into a table others refer to would behave as in SQL Server. Restore tables drops the schema and runs this again.
 */
export const EXAM_SCRIPT = `
CREATE TABLE exam.shelves (
  shelf_id  INT NOT NULL CONSTRAINT PK_shelves PRIMARY KEY,
  label     VARCHAR(10) NOT NULL CONSTRAINT UQ_shelves_label UNIQUE,
  floor_no  INT NOT NULL
);

CREATE TABLE exam.authors (
  author_id INT NOT NULL CONSTRAINT PK_authors PRIMARY KEY,
  full_name NVARCHAR(60) NOT NULL,
  country   NVARCHAR(40) NULL
);

CREATE TABLE exam.books (
  book_id        INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_books PRIMARY KEY,
  title          NVARCHAR(100) NOT NULL,
  author_id      INT NOT NULL CONSTRAINT FK_books_authors REFERENCES exam.authors (author_id),
  shelf_id       INT NULL CONSTRAINT FK_books_shelves REFERENCES exam.shelves (shelf_id),
  genre          VARCHAR(20) NULL,
  published_year INT NULL,
  pages          INT NOT NULL CONSTRAINT CK_books_pages CHECK (pages > 0),
  price          DECIMAL(6,2) NOT NULL CONSTRAINT CK_books_price CHECK (price >= 0)
);

CREATE TABLE exam.members (
  member_id   INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_members PRIMARY KEY,
  full_name   NVARCHAR(60) NOT NULL,
  email       VARCHAR(80) NULL CONSTRAINT UQ_members_email UNIQUE,
  city        NVARCHAR(40) NULL,
  joined_on   DATE NOT NULL,
  referred_by INT NULL
);

CREATE TABLE exam.loans (
  loan_id     INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_loans PRIMARY KEY,
  book_id     INT NOT NULL CONSTRAINT FK_loans_books REFERENCES exam.books (book_id) ON DELETE CASCADE,
  member_id   INT NULL CONSTRAINT FK_loans_members REFERENCES exam.members (member_id) ON DELETE SET NULL,
  loaned_at   DATETIME NOT NULL,
  due_on      DATE NOT NULL,
  returned_at DATETIME NULL,
  fine        DECIMAL(5,2) NULL CONSTRAINT CK_loans_fine CHECK (fine >= 0)
);

CREATE TABLE exam.reviews (
  member_id   INT NOT NULL CONSTRAINT FK_reviews_members REFERENCES exam.members (member_id),
  book_id     INT NOT NULL CONSTRAINT FK_reviews_books REFERENCES exam.books (book_id) ON DELETE CASCADE,
  stars       INT NOT NULL CONSTRAINT CK_reviews_stars CHECK (stars BETWEEN 1 AND 5),
  reviewed_on DATE NOT NULL,
  CONSTRAINT PK_reviews PRIMARY KEY (member_id, book_id)
);

CREATE TABLE exam.log (
  log_id    INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_log PRIMARY KEY,
  event     VARCHAR(20) NOT NULL,
  book_id   INT NULL,
  member_id INT NULL,
  note      NVARCHAR(200) NULL
);

INSERT INTO exam.shelves (shelf_id, label, floor_no) VALUES
  (1, 'A1', 0), (2, 'A2', 0), (3, 'B1', 1), (4, 'B2', 1), (5, 'C1', 2);

INSERT INTO exam.authors (author_id, full_name, country) VALUES
  (1, N'Clara Mendes', N'Portugal'), (2, N'Tomás Reis', N'Portugal'), (3, N'Hanna Berg', N'Sweden'),
  (4, N'Oskar Lind', N'Sweden'), (5, N'Amara Okafor', N'Nigeria'), (6, N'Lucía Ferrer', N'Spain'),
  (7, N'Daniel Kraus', NULL), (8, N'Mei Tanaka', N'Japan');

SET IDENTITY_INSERT exam.books ON;
INSERT INTO exam.books (book_id, title, author_id, shelf_id, genre, published_year, pages, price) VALUES
  (1, N'The Salt Road', 1, 1, 'Novel', 2015, 320, 18.90),
  (2, N'Harbour Lights', 1, 1, 'Novel', 2019, 280, 16.50),
  (3, N'A Short History of Tiles', 2, 3, 'History', 2011, 210, 24.00),
  (4, N'Cork and Stone', 2, 3, 'History', 2020, 190, 22.00),
  (5, N'Northern Gardens', 3, 2, 'Nature', 2018, 150, 29.90),
  (6, N'Winter Birds', 3, 2, 'Nature', 2021, 140, 29.90),
  (7, N'The Quiet Lake', 4, 1, 'Crime', 2016, 410, 14.00),
  (8, N'Cold Ledger', 4, 1, 'Crime', 2022, 380, 15.50),
  (9, N'Rivers of Lagos', 5, 4, 'Novel', 2017, 350, 19.00),
  (10, N'Small Engines', 5, 4, NULL, 2023, 260, 12.00),
  (11, N'Learning SQL by Hand', 7, 3, 'Tech', 2024, 300, 35.00),
  (12, N'Data Without Tears', 7, NULL, 'Tech', 2025, 240, 32.00),
  (13, N'Madrid at Night', 6, 2, 'Novel', 2014, 300, 17.00),
  (14, N'The Olive Ledger', 6, NULL, 'Crime', NULL, 330, 13.50),
  (15, N'Tide Tables', 2, 3, 'History', 2009, 180, 9.90),
  (16, N'Paper Cranes', 5, 4, 'Novel', 2020, 290, 19.00);
SET IDENTITY_INSERT exam.books OFF;

SET IDENTITY_INSERT exam.members ON;
INSERT INTO exam.members (member_id, full_name, email, city, joined_on, referred_by) VALUES
  (1, N'Rita Alves', 'rita@mail.pt', N'Lisbon', '2023-02-10', NULL),
  (5, N'Eva Moreira', 'eva@mail.pt', N'Braga', '2024-03-30', NULL),
  (8, N'Hugo Matos', 'hugo@mail.pt', N'Coimbra', '2025-02-18', NULL),
  (10, N'João Faria', 'joao@mail.pt', N'Faro', '2025-12-01', NULL);
INSERT INTO exam.members (member_id, full_name, email, city, joined_on, referred_by) VALUES
  (2, N'Bruno Dias', 'bruno@mail.pt', N'Porto', '2023-05-21', 1),
  (3, N'Carla Nunes', NULL, N'Lisbon', '2023-09-03', 1),
  (6, N'Filipe Rocha', 'filipe@mail.pt', N'Porto', '2024-06-11', 5),
  (9, N'Irene Lopes', 'irene@mail.pt', NULL, '2025-07-07', 8);
INSERT INTO exam.members (member_id, full_name, email, city, joined_on, referred_by) VALUES
  (4, N'David Silva', 'david@mail.pt', NULL, '2024-01-15', 2),
  (7, N'Gabriela Pinto', 'gabi@mail.pt', N'Lisbon', '2024-11-02', 3);
INSERT INTO exam.members (member_id, full_name, email, city, joined_on, referred_by) VALUES
  (11, N'Kátia Reis', 'katia@mail.pt', N'Lisbon', '2026-01-20', 7);
SET IDENTITY_INSERT exam.members OFF;

SET IDENTITY_INSERT exam.loans ON;
INSERT INTO exam.loans (loan_id, book_id, member_id, loaned_at, due_on, returned_at, fine) VALUES
  (1, 1, 1, '2026-01-05 10:15', '2026-01-19', '2026-01-18 17:30', NULL),
  (2, 7, 2, '2026-01-07 12:00', '2026-01-21', '2026-01-25 11:00', 2.00),
  (3, 3, 3, '2026-01-12 09:40', '2026-01-26', '2026-01-26 19:05', NULL),
  (4, 5, 1, '2026-02-02 16:20', '2026-02-16', '2026-02-10 10:00', NULL),
  (5, 9, 4, '2026-02-03 11:30', '2026-02-17', '2026-03-01 14:45', 6.00),
  (6, 2, 5, '2026-02-14 15:00', '2026-02-28', '2026-02-27 18:10', NULL),
  (7, 7, 6, '2026-03-01 10:05', '2026-03-15', '2026-03-14 12:00', NULL),
  (8, 8, 2, '2026-03-03 17:45', '2026-03-17', NULL, NULL),
  (9, 11, 7, '2026-03-10 13:10', '2026-03-24', '2026-03-24 09:30', NULL),
  (10, 6, 3, '2026-03-31 18:20', '2026-04-14', '2026-04-20 16:00', 3.00),
  (11, 13, 8, '2026-04-02 09:00', '2026-04-16', '2026-04-15 10:30', NULL),
  (12, 1, 6, '2026-04-11 11:45', '2026-04-25', '2026-04-24 17:00', NULL),
  (13, 12, 9, '2026-04-20 14:30', '2026-05-04', NULL, NULL),
  (14, 9, 1, '2026-05-05 10:00', '2026-05-19', '2026-05-19 18:40', NULL),
  (15, 3, 5, '2026-05-12 12:15', '2026-05-26', '2026-06-02 11:20', 3.50),
  (16, 16, 4, '2026-05-20 16:40', '2026-06-03', '2026-06-01 09:15', NULL),
  (17, 7, 8, '2026-06-01 10:30', '2026-06-15', '2026-06-14 13:00', NULL),
  (18, 5, 2, '2026-06-10 15:50', '2026-06-24', NULL, NULL),
  (19, 11, 3, '2026-06-18 11:00', '2026-07-02', NULL, NULL),
  (20, 2, 7, '2026-06-25 17:20', '2026-07-09', NULL, NULL),
  (21, 13, 1, '2026-06-29 09:45', '2026-07-13', NULL, NULL),
  (22, 8, 9, '2026-02-03 16:00', '2026-02-03', '2026-01-20 10:00', 0.00),
  (23, 15, 2, '2026-06-20 14:00', '2026-07-04', NULL, NULL),
  (24, 10, NULL, '2026-01-15 12:00', '2026-01-29', '2026-01-28 15:00', NULL);
SET IDENTITY_INSERT exam.loans OFF;

INSERT INTO exam.reviews (member_id, book_id, stars, reviewed_on) VALUES
  (1, 1, 5, '2026-01-20'), (1, 5, 4, '2026-02-12'), (2, 7, 3, '2026-01-26'), (3, 3, 4, '2026-01-28'),
  (4, 9, 5, '2026-03-02'), (5, 2, 4, '2026-03-01'), (6, 7, 5, '2026-03-16'), (7, 11, 5, '2026-03-25'),
  (3, 6, 2, '2026-04-21'), (8, 13, 4, '2026-04-16'), (6, 1, 5, '2026-04-26'), (1, 9, 4, '2026-05-20'),
  (5, 3, 3, '2026-06-03'), (4, 16, 4, '2026-06-02'), (8, 7, 4, '2026-06-15');
`
