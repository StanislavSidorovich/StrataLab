// Free-practice starter sheets: a T-SQL tab on the library (schema `exam`, as `#practice=exam` uses) or on the demo shop,
// prefilled with tasks as comments and room under each. The text is built by src/core/starterSheets.ts. Every answer and
// every row count is run by tests/starterSheets.test.ts, so a sheet cannot drift from its data. Levels follow
// docs/exam-levels-2026-12-11.md: Basic = one idea, Core = two ideas or several tables, Exam+ = the obvious answer is wrong.
// Tasks are new: none repeats a task of the guided practice.

export type SheetId = 'library' | 'demo'
export type SheetLevel = 'Basic' | 'Core' | 'Exam+'

export interface SheetTask {
  /** the heading it sits under; a new heading starts a group */
  topic: string
  level: SheetLevel
  /** what to do, one or two comment lines (no line break inside) */
  text: string
  /** the model answer: no blank line inside; shown in the answer block */
  answer: string
  /** rows the answer's last result has */
  rows?: number
  /** a task that changes things: a SELECT that shows the result, with its row count (run after `answer`) */
  check?: string
  checkRows?: number
}

export interface SheetDef {
  id: SheetId
  /** the tab's title, and the menu item */
  title: string
  /** what the sheet is about, for its first line */
  about: string
  tasks: SheetTask[]
}

const LIBRARY: SheetTask[] = [
  // Lesson 9 · Selection and NULL
  {
    topic: 'Lesson 9 · Selection and NULL',
    level: 'Basic',
    text: 'Title and year of the books published before 2015.',
    answer: 'SELECT title, published_year FROM exam.books WHERE published_year < 2015;',
    rows: 3,
  },
  {
    topic: 'Lesson 9 · Selection and NULL',
    level: 'Exam+',
    text: 'Every book that is not Crime. A book with no genre is not Crime either.',
    answer: "SELECT title, genre FROM exam.books WHERE genre <> 'Crime' OR genre IS NULL;",
    rows: 13,
  },
  {
    topic: 'Lesson 9 · Selection and NULL',
    level: 'Core',
    text: 'Members who joined in 2024 and live in Lisbon or Porto (name and city).',
    answer: "SELECT full_name, city FROM exam.members WHERE joined_on >= '2024-01-01' AND joined_on < '2025-01-01' AND (city = 'Lisbon' OR city = 'Porto');",
    rows: 2,
  },
  // Lessons 9-10 · JOINs
  {
    topic: 'Lessons 9-10 · JOINs',
    level: 'Basic',
    text: 'Every loan with the title of its book (loan_id, title).',
    answer: 'SELECT l.loan_id, b.title FROM exam.loans l JOIN exam.books b ON b.book_id = l.book_id;',
    rows: 24,
  },
  {
    topic: 'Lessons 9-10 · JOINs',
    level: 'Core',
    text: 'Reviews of 4 stars or more: member name, book title, stars.',
    answer: 'SELECT m.full_name, b.title, r.stars FROM exam.reviews r JOIN exam.members m ON m.member_id = r.member_id JOIN exam.books b ON b.book_id = r.book_id WHERE r.stars >= 4;',
    rows: 12,
  },
  {
    topic: 'Lessons 9-10 · JOINs',
    level: 'Exam+',
    text: 'Every member with the number of reviews they wrote, 0 for those who wrote none.',
    answer: 'SELECT m.full_name, COUNT(r.book_id) AS reviews FROM exam.members m LEFT JOIN exam.reviews r ON r.member_id = m.member_id GROUP BY m.member_id, m.full_name;',
    rows: 11,
  },
  // Lesson 10 · Subqueries
  {
    topic: 'Lesson 10 · Subqueries',
    level: 'Basic',
    text: 'Titles of the books that were lent at least once, with IN.',
    answer: 'SELECT title FROM exam.books WHERE book_id IN (SELECT book_id FROM exam.loans);',
    rows: 14,
  },
  {
    topic: 'Lesson 10 · Subqueries',
    level: 'Core',
    text: 'Books dearer than the average price of their own genre (title, genre, price).',
    answer: 'SELECT b.title, b.genre, b.price FROM exam.books b WHERE b.price > (SELECT AVG(x.price) FROM exam.books x WHERE x.genre = b.genre);',
    rows: 7,
  },
  // Lessons 10-11 · GROUP BY and HAVING
  {
    topic: 'Lessons 10-11 · GROUP BY and HAVING',
    level: 'Basic',
    text: 'How many times each book was lent (book_id, loans), books never lent left out.',
    answer: 'SELECT book_id, COUNT(*) AS loans FROM exam.loans GROUP BY book_id;',
    rows: 14,
  },
  {
    topic: 'Lessons 10-11 · GROUP BY and HAVING',
    level: 'Core',
    text: 'Genres whose books average over 20 in price, with the number of books in each.',
    answer: 'SELECT genre, COUNT(*) AS books, AVG(price) AS avg_price FROM exam.books GROUP BY genre HAVING AVG(price) > 20;',
    rows: 2,
  },
  {
    topic: 'Lessons 10-11 · GROUP BY and HAVING',
    level: 'Exam+',
    text: 'The average fine over all 24 loans, a loan without a fine counting as 0.',
    answer: 'SELECT AVG(ISNULL(fine, 0)) AS avg_fine FROM exam.loans;',
    rows: 1,
  },
  // Lesson 11 · INSERT, UPDATE, DELETE
  {
    topic: 'Lesson 11 · INSERT, UPDATE and DELETE',
    level: 'Basic',
    text: 'Member 9 reviews book 12 with 5 stars, dated today. Then check the row.',
    answer: 'INSERT INTO exam.reviews (member_id, book_id, stars, reviewed_on) VALUES (9, 12, 5, CAST(GETDATE() AS DATE));',
    check: 'SELECT * FROM exam.reviews WHERE member_id = 9 AND book_id = 12;',
    checkRows: 1,
  },
  {
    topic: 'Lesson 11 · INSERT, UPDATE and DELETE',
    level: 'Exam+',
    text: "Member 2 comes in and returns everything still out: set returned_at to now. The old returns must keep their dates.",
    answer: 'UPDATE exam.loans SET returned_at = GETDATE() WHERE member_id = 2 AND returned_at IS NULL;',
    check: "SELECT loan_id FROM exam.loans WHERE member_id = 2 AND returned_at < '2026-02-01';",
    checkRows: 1,
  },
  // Lessons 11-12 · Constraints
  {
    topic: 'Lessons 11-12 · Constraints',
    level: 'Core',
    text: 'Create exam.wishlist: member_id and book_id (both keys to their tables, together the primary key) and added_on (DATE, default today). Add one row, then check.',
    answer: `CREATE TABLE exam.wishlist (member_id INT NOT NULL REFERENCES exam.members (member_id), book_id INT NOT NULL REFERENCES exam.books (book_id), added_on DATE NOT NULL DEFAULT CAST(GETDATE() AS DATE), PRIMARY KEY (member_id, book_id));
INSERT INTO exam.wishlist (member_id, book_id) VALUES (3, 11);`,
    check: 'SELECT * FROM exam.wishlist;',
    checkRows: 1,
  },
  // Lesson 12 · Procedures and triggers
  {
    topic: 'Lesson 12 · Procedures and triggers',
    level: 'Exam+',
    text: 'A trigger on exam.reviews: after DELETE, one log row per deleted review (event \'review-del\', book_id, member_id). Then delete the reviews of member 4 (two) and check the log.',
    answer: `CREATE OR ALTER TRIGGER exam.trg_review_del ON exam.reviews AFTER DELETE AS
BEGIN
INSERT INTO exam.log (event, book_id, member_id) SELECT 'review-del', book_id, member_id FROM deleted;
END;
GO
DELETE FROM exam.reviews WHERE member_id = 4;`,
    check: "SELECT * FROM exam.log WHERE event = 'review-del';",
    checkRows: 2,
  },
  // Lesson 13 · Views
  {
    topic: 'Lesson 13 · Views',
    level: 'Core',
    text: 'A view exam.v_book_ratings: title, number of reviews and average stars of every reviewed book. Then ask it for the books with 2 reviews or more.',
    answer: `CREATE OR ALTER VIEW exam.v_book_ratings AS
SELECT b.title, COUNT(*) AS reviews, AVG(1.0 * r.stars) AS avg_stars FROM exam.books b JOIN exam.reviews r ON r.book_id = b.book_id GROUP BY b.book_id, b.title;
GO
SELECT title, reviews, avg_stars FROM exam.v_book_ratings WHERE reviews >= 2;`,
    rows: 4,
  },
]

const DEMO: SheetTask[] = [
  {
    topic: 'Selecting and filtering',
    level: 'Basic',
    text: 'Name and price of the Tea products, cheapest first.',
    answer: "SELECT product_name, price FROM demo.products WHERE category = 'Tea' ORDER BY price;",
    rows: 3,
  },
  {
    topic: 'Selecting and filtering',
    level: 'Core',
    text: 'Customers from Lisbon who signed up in 2024 or later, newest first (full_name, signup_date).',
    answer: "SELECT full_name, signup_date FROM demo.customers WHERE city = 'Lisbon' AND signup_date >= '2024-01-01' ORDER BY signup_date DESC;",
    rows: 19,
  },
  {
    topic: 'Selecting and filtering',
    level: 'Exam+',
    text: 'All orders placed on 31 December 2024 (order_id, ordered_at). An order has a time too.',
    answer: "SELECT order_id, ordered_at FROM demo.orders WHERE ordered_at >= '2024-12-31' AND ordered_at < '2025-01-01';",
    rows: 1,
  },
  {
    topic: 'JOINs',
    level: 'Basic',
    text: 'Every order line with the product name (order_id, product_name, quantity).',
    answer: 'SELECT oi.order_id, p.product_name, oi.quantity FROM demo.order_items oi JOIN demo.products p ON p.product_id = oi.product_id;',
    rows: 3000,
  },
  {
    topic: 'JOINs',
    level: 'Core',
    text: 'Revenue per product category (quantity times price), biggest first.',
    answer: 'SELECT p.category, SUM(oi.quantity * p.price) AS revenue FROM demo.order_items oi JOIN demo.products p ON p.product_id = oi.product_id GROUP BY p.category ORDER BY revenue DESC;',
    rows: 5,
  },
  {
    topic: 'JOINs',
    level: 'Exam+',
    text: 'Customers who have no delivered order, those who never ordered included (full_name only).',
    answer: "SELECT c.full_name FROM demo.customers c LEFT JOIN demo.orders o ON o.customer_id = c.customer_id AND o.status = 'delivered' WHERE o.order_id IS NULL;",
    rows: 3,
  },
  {
    topic: 'Grouping and subqueries',
    level: 'Basic',
    text: 'How many orders each status has.',
    answer: 'SELECT status, COUNT(*) AS orders FROM demo.orders GROUP BY status;',
    rows: 4,
  },
  {
    topic: 'Grouping and subqueries',
    level: 'Core',
    text: 'Acquisition channels with more than 45 customers (channel, customers).',
    answer: 'SELECT channel, COUNT(*) AS customers FROM demo.customers GROUP BY channel HAVING COUNT(*) > 45;',
    rows: 3,
  },
  {
    topic: 'Grouping and subqueries',
    level: 'Core',
    text: 'The five best-selling products by units (product_name, units).',
    answer: 'SELECT TOP 5 p.product_name, SUM(oi.quantity) AS units FROM demo.order_items oi JOIN demo.products p ON p.product_id = oi.product_id GROUP BY p.product_id, p.product_name ORDER BY units DESC, p.product_id;',
    rows: 5,
  },
  {
    topic: 'Grouping and subqueries',
    level: 'Core',
    text: 'Products dearer than the average of their own category (product_name, category, price).',
    answer: 'SELECT p.product_name, p.category, p.price FROM demo.products p WHERE p.price > (SELECT AVG(x.price) FROM demo.products x WHERE x.category = p.category);',
    rows: 6,
  },
  {
    topic: 'Grouping and subqueries',
    level: 'Exam+',
    text: 'The average quantity per order line, with decimals (whole-number maths would cut it).',
    answer: 'SELECT AVG(1.0 * quantity) AS avg_quantity FROM demo.order_items;',
    rows: 1,
  },
  {
    topic: 'Grouping and subqueries',
    level: 'Exam+',
    text: 'Customers who have both a returned and a cancelled order (full_name).',
    answer: "SELECT c.full_name FROM demo.customers c WHERE EXISTS (SELECT 1 FROM demo.orders o WHERE o.customer_id = c.customer_id AND o.status = 'returned') AND EXISTS (SELECT 1 FROM demo.orders o WHERE o.customer_id = c.customer_id AND o.status = 'cancelled');",
    rows: 82,
  },
]

export const SHEETS: Record<SheetId, SheetDef> = {
  library: { id: 'library', title: 'Free practice: library', about: 'the library (schema exam, the tables of Database Development (T-SQL))', tasks: LIBRARY },
  demo: { id: 'demo', title: 'Free practice: demo shop', about: 'the demo shop (schema demo: customers, products, orders, order_items)', tasks: DEMO },
}

export const SHEET_IDS = Object.keys(SHEETS) as SheetId[]
