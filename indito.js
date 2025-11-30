const express = require("express");
const session = require("express-session");
const bodyParser = require("body-parser");
const db = require("./adatbazis");
const app = express();

// --- SZERVER BEÁLLÍTÁSOK
const PORT = 4144; // Belső port
const ROOT_PATH = "/app144"; // Útvonal prefix

app.set("view engine", "ejs");
app.use(ROOT_PATH, express.static("public")); // Statikus fájlok (css)
app.use(bodyParser.urlencoded({ extended: true }));

// Session beállítása (bejelentkezéshez)
app.use(
  session({
    secret: "titkos_jelszo_levente_projekt",
    resave: false,
    saveUninitialized: true,
  })
);

// Router létrehozása a prefix miatt
const router = express.Router();

// Middleware: Minden oldal megkapja ezeket az adatokat
router.use((req, res, next) => {
  res.locals.user = req.session.user || null;
  res.locals.role = req.session.role || "visitor";
  res.locals.root = ROOT_PATH; // Ezt használjuk a linkeknél!
  next();
});

// --- ÚTVONALAK ---

// 1. FŐOLDAL
router.get("/", (req, res) => {
  res.render("index", { page: "home" });
});

// 2. BEJELENTKEZÉS
router.get("/login", (req, res) =>
  res.render("login", { page: "login", error: null })
);

router.post("/login", (req, res) => {
  const { username, password } = req.body;
  // Ellenőrizzük, hogy van-e ilyen user (admin vagy user)
  db.query(
    "SELECT * FROM users WHERE username = ? AND password = ?",
    [username, password],
    (err, results) => {
      if (err) {
        console.error(err);
        return res.send("Adatbázis hiba");
      }

      if (results.length > 0) {
        req.session.user = results[0].username;
        req.session.role = results[0].role;
        res.redirect(ROOT_PATH + "/");
      } else {
        res.render("login", { page: "login", error: "Hibás adatok!" });
      }
    }
  );
});

// REGISZTRÁCIÓ
router.post("/register", (req, res) => {
  const { username, password } = req.body;

  // 1. Létrehozzuk a felhasználót
  db.query(
    "INSERT INTO users (username, password, role) VALUES (?, ?, 'user')",
    [username, password],
    (err) => {
      if (err) {
        // Ha hiba van (pl. már létezik a név), visszaküldjük a hibaüzenetet
        return res.render("login", {
          page: "login",
          error: "A felhasználónév már foglalt!",
        });
      }

      // 2. HA SIKERES, AZONNAL BELÉPTETJÜK (Beállítjuk a sessiont)
      req.session.user = username;
      req.session.role = "user"; // Alapból sima user

      // 3. Mentjük a munkamenetet és visszairányítjuk a főoldalra
      req.session.save(() => {
        res.redirect(ROOT_PATH + "/");
      });
    }
  );
});

// KIJELENTKEZÉS
router.get("/logout", (req, res) => {
  req.session.destroy();
  res.redirect(ROOT_PATH + "/");
});

// 3. ADATBÁZIS MENÜ (Összetett lekérdezés JOIN-nal)
router.get("/adatbazis", (req, res) => {
  // Itt a film.txt és mozi.txt oszlopneveit használjuk (cim, nev, ev)
  const sql = `
        SELECT film.cim, film.ev, mozi.nev, eloadas.datum, eloadas.nezoszam 
        FROM eloadas 
        JOIN film ON eloadas.filmid = film.id 
        JOIN mozi ON eloadas.moziid = mozi.id
        LIMIT 100`; // Csak az első 100-at kérjük le, hogy ne legyen lassú

  db.query(sql, (err, results) => {
    if (err) {
      console.error(err);
      return res.send("Hiba a lekérdezésben");
    }
    res.render("adatbazis", { page: "adatbazis", data: results });
  });
});

// 4. KAPCSOLAT MENÜ
router.get("/kapcsolat", (req, res) =>
  res.render("kapcsolat", { page: "kapcsolat" })
);

router.post("/kapcsolat", (req, res) => {
  const { message } = req.body;
  const sender = req.session.user || "Vendég";
  db.query(
    "INSERT INTO messages (sender, content) VALUES (?, ?)",
    [sender, message],
    (err) => {
      res.redirect(ROOT_PATH + "/kapcsolat");
    }
  );
});

// 5. ÜZENETEK MENÜ (Csak bejelentkezetteknek)
router.get("/uzenetek", (req, res) => {
  if (req.session.role === "visitor") return res.redirect(ROOT_PATH + "/login");

  db.query("SELECT * FROM messages ORDER BY timestamp DESC", (err, results) => {
    res.render("uzenetek", { page: "uzenetek", messages: results });
  });
});

// 6. ADMIN CRUD MENÜ (Csak Adminnak)
router.get("/admin", (req, res) => {
  if (req.session.role !== "admin") return res.send("Nincs jogosultságod!");

  db.query("SELECT * FROM film LIMIT 100", (err, results) => {
    res.render("crud", { page: "crud", films: results });
  });
});

// CRUD - Létrehozás
router.post("/add-film", (req, res) => {
  if (req.session.role !== "admin") return res.sendStatus(403);
  const { cim, ev, hossz } = req.body;
  // Generálunk egy ID-t, mert a txt fájlok miatt nem biztos, hogy auto_increment van beállítva
  const randomID = Math.floor(Math.random() * 100000) + 1000;

  db.query(
    "INSERT INTO film (id, cim, ev, hossz) VALUES (?, ?, ?, ?)",
    [randomID, cim, ev, hossz],
    (err) => {
      if (err) console.error(err);
      res.redirect(ROOT_PATH + "/admin");
    }
  );
});

// CRUD - Törlés
router.post("/delete-film", (req, res) => {
  if (req.session.role !== "admin") return res.sendStatus(403);
  const { id } = req.body;
  db.query("DELETE FROM film WHERE id = ?", [id], (err) => {
    if (err) console.error(err);
    res.redirect(ROOT_PATH + "/admin");
  });
});

// CRUD - Módosítás (Cím átírása)
router.post("/update-film", (req, res) => {
  if (req.session.role !== "admin") return res.sendStatus(403);
  const { id, cim } = req.body;
  db.query("UPDATE film SET cim = ? WHERE id = ?", [cim, id], (err) => {
    if (err) console.error(err);
    res.redirect(ROOT_PATH + "/admin");
  });
});

// A Router csatolása
app.use(ROOT_PATH, router);

// Indítás
app.listen(PORT, () => {
  console.log(
    `Szerver fut a következő címen: http://localhost:${PORT}${ROOT_PATH}`
  );
});
