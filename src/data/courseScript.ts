// The example script of the guide "Load your course script into the T-SQL tab" (src/ui/CourseScriptDialog.tsx): our own
// made-up bike shop, written the way a course script is (a database, GO between batches, tables, rows, a procedure, a
// query), so the guide's screenshots and its "Open the example" button show the real steps. Never a course's own script.

export const COURSE_SCRIPT_NAME = 'bike-shop.sql'

export const COURSE_SCRIPT = `-- Bike shop: a made-up example of a course script (Quaera Lab guide)
USE master;
GO
DROP DATABASE IF EXISTS bike_shop;  -- so the script can be run again
GO
CREATE DATABASE bike_shop;
GO
USE bike_shop;
GO

CREATE TABLE dbo.bikes (
  bike_id  INT IDENTITY(1,1) PRIMARY KEY,
  model    NVARCHAR(40) NOT NULL,
  kind     VARCHAR(10) NOT NULL CHECK (kind IN ('road', 'city', 'mountain')),
  price    DECIMAL(7,2) NOT NULL CHECK (price > 0)
);

CREATE TABLE dbo.rentals (
  rental_id INT IDENTITY(1,1) PRIMARY KEY,
  bike_id   INT NOT NULL REFERENCES dbo.bikes (bike_id) ON DELETE CASCADE,
  hours     INT NOT NULL CHECK (hours BETWEEN 1 AND 72)
);
GO

INSERT INTO dbo.bikes (model, kind, price) VALUES
  (N'Gazelle Tour', 'city', 640.00), (N'Ridge 29', 'mountain', 1190.00), (N'Swift R', 'road', 1450.00);
INSERT INTO dbo.rentals (bike_id, hours) VALUES (1, 3), (1, 5), (2, 8), (3, 2);
GO

CREATE OR ALTER PROCEDURE dbo.rent_bike @bike_id INT, @hours INT
AS
BEGIN
  INSERT INTO dbo.rentals (bike_id, hours) VALUES (@bike_id, @hours);
  PRINT CONCAT('Rental ', SCOPE_IDENTITY(), ': bike ', @bike_id, ' for ', @hours, ' h');
END
GO

EXEC dbo.rent_bike @bike_id = 2, @hours = 4;

SELECT b.model, COUNT(*) AS rentals, SUM(r.hours) AS hours
FROM dbo.bikes b
JOIN dbo.rentals r ON r.bike_id = b.bike_id
GROUP BY b.model
ORDER BY hours DESC;
`
