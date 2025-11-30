const mysql = require("mysql2");

const db = mysql.createConnection({
  host: "localhost",
  user: "studb144",
  password: "[UCONipCCY.A!NbM",
  database: "studb144",
  multipleStatements: true,
});

db.connect((err) => {
  if (err) {
    console.error("Hiba a MySQL csatlakozáskor: " + err.stack);
    return;
  }
  console.log("Sikeres csatlakozás a MySQL adatbázishoz (studb144).");
});

module.exports = db;
