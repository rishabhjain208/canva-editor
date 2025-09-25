const express = require("express");
const cors = require("cors");
const path = require("path");
const multer = require("multer");
const fsExtra = require("fs-extra");
const app = express();
app.use(cors());

const fs = require("fs");

app.use(express.json());
app.use(express.static(__dirname + "/public")); //Serves resources from public folder

// Multer setup
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, "uploads/"),
  filename: (req, file, cb) => cb(null, Date.now() + "-" + file.originalname),
});
const upload = multer({ storage });

// ------------------ TEMPLATE ROUTES ------------------

// Export template
app.post(
  "/api/templates/export-template",
  upload.array("images"),
  async (req, res) => {
    try {
      const { templateName, textBoxes } = req.body;

      if (!templateName || !textBoxes) {
        return res
          .status(400)
          .json({
            status: "error",
            message: "Template name and textBoxes are required",
          });
      }

      if (!req.files || req.files.length === 0) {
        return res
          .status(400)
          .json({ status: "error", message: "At least one image is required" });
      }

      const images = req.files.map((file) => file.path);
      const template = {
        templateName,
        textBoxes: JSON.parse(textBoxes),
        images,
      };

      const templatePath = path.join(
        __dirname,
        "templates",
        `${templateName}.json`
      );
      await fsExtra.outputJson(templatePath, template, { spaces: 2 });

      res
        .status(201)
        .json({
          status: "success",
          message: "Template exported successfully",
          templatePath,
        });
    } catch (error) {
      console.error(error);
      res
        .status(500)
        .json({
          status: "error",
          message: "Failed to export template",
          error: error.message,
        });
    }
  }
);

// Import template
app.get("/api/templates/import-template/:templateName", async (req, res) => {
  try {
    const { templateName } = req.params;
    if (!templateName)
      return res
        .status(400)
        .json({ status: "error", message: "Template name is required" });

    const templatePath = path.join(
      __dirname,
      "templates",
      `${templateName}.json`
    );
    if (!(await fsExtra.pathExists(templatePath))) {
      return res
        .status(404)
        .json({ status: "error", message: "Template not found" });
    }

    const template = await fsExtra.readJson(templatePath);
    res
      .status(200)
      .json({
        status: "success",
        message: "Template imported successfully",
        template,
      });
  } catch (error) {
    console.error(error);
    res
      .status(500)
      .json({
        status: "error",
        message: "Failed to import template",
        error: error.message,
      });
  }
});

// Fill template
app.post("/api/templates/fill-template", async (req, res) => {
  try {
    const { templateName, textBoxValues, imageReplacements } = req.body;
console.log(req.body);
    if (!templateName)
      return res
        .status(400)
        .json({ status: "error", message: "Template name is required" });

    const templatePath = path.join(
      __dirname,
      "templates",
      `${templateName}.json`
    );
    if (!(await fsExtra.pathExists(templatePath))) {
      return res
        .status(404)
        .json({ status: "error", message: "Template not found" });
    }

    const template = await fsExtra.readJson(templatePath);

    // Update text boxes
    if (textBoxValues) {
      template.textBoxes.forEach((box) => {
        if (textBoxValues[box.id]) box.value = textBoxValues[box.id];
      });
    }

    // Update images
    if (imageReplacements) {
      template.images = template.images.map(
        (imgPath, idx) => imageReplacements[idx] || imgPath
      );
    }

    res
      .status(200)
      .json({
        status: "success",
        message: "Template filled successfully",
        template,
      });
  } catch (error) {
    console.error(error);
    res
      .status(500)
      .json({
        status: "error",
        message: "Failed to fill template",
        error: error.message,
      });
  }
});

function paginateArrayWithFilter(array, size = 30, index = 0, keyword = "") {
  const startIndex = index * size;
  const endIndex = startIndex + size;
  let filteredArray = array;
  if (keyword && keyword !== "") {
    const lowerCaseKeyword = keyword.toLowerCase();
    filteredArray = array.filter((item) =>
      JSON.stringify(item).toLowerCase().includes(lowerCaseKeyword)
    );
  }

  return filteredArray.slice(startIndex, endIndex);
}

function handleFontStyleName(fontName, style) {
  if (style === "regular") return fontName + " Regular";

  const fontStrong = parseInt(style);
  if (style.includes("italic")) {
    return fontName + (fontStrong ? ` Italic Bold ${fontStrong}` : " Italic");
  }

  if (!fontStrong) return fontName + " Regular";
  return fontName + ` Bold ${fontStrong}`;
}

function searchKeywords(query, data) {
  if (!query) return [];
  const lowerCaseQuery = query.toLowerCase();
  const uniqueKeywords = new Set();

  data.forEach((item) => {
    const lowerCaseDesc = item.desc.toLowerCase();
    const keywords = lowerCaseDesc.split(" ");

    keywords.forEach((keyword) => {
      if (keyword.includes(lowerCaseQuery)) {
        uniqueKeywords.add(keyword);
      }
    });
  });

  return Array.from(uniqueKeywords);
}

/**
 * Get draft fonts
 */
app.get("/api/draft-fonts", async (req, res) => {
  console.log(req.query);
  fs.readFile(
    path.join(__dirname, "./json/draft-fonts.json"),
    "utf8",
    (err, jsonString) => {
      if (err) {
        console.error(err);
        res.send(null);
        return;
      }
      const filtered = JSON.parse(jsonString).items.map((font) => {
        return {
          family: font.family,
          styles: Object.keys(font.files).map((style) => {
            return {
              name: handleFontStyleName(font.family, style),
              style,
              url: font.files[style],
            };
          }),
        };
      });
      res.send({ data: filtered });
    }
  );
});

/**
 * Get fonts
 */
app.get("/api/fonts", async (req, res) => {
  fs.readFile(
    path.join(__dirname, "./json/fonts.json"),
    "utf8",
    (err, jsonString) => {
      if (err) {
        console.error(err);
        res.send(null);
        return;
      }
      const { ps, pi, kw } = req.query;
      res.send(
        paginateArrayWithFilter(JSON.parse(jsonString).data, +ps, +pi, kw)
      );
    }
  );
});

/**
 * Search templates
 */
app.get("/api/templates", async (req, res) => {
  fs.readFile(
    path.join(__dirname, "./json/templates.json"),
    "utf8",
    (err, jsonString) => {
      if (err) {
        console.error(err);
        res.send(null);
        return;
      }
      const { ps, pi, kw } = req.query;
      res.send(
        paginateArrayWithFilter(JSON.parse(jsonString).data, +ps, +pi, kw)
      );
    }
  );
});

/**
 * Search template keywords
 */
app.get("/api/template-suggestion", async (req, res) => {
  fs.readFile(
    path.join(__dirname, "./json/templates.json"),
    "utf8",
    (err, jsonString) => {
      if (err) {
        console.error(err);
        res.send(null);
        return;
      }
      const rs = searchKeywords(req.query.kw, JSON.parse(jsonString).data);
      res.send(rs.map((kw, idx) => ({ id: idx + 1, name: kw })));
    }
  );
});

/**
 * Search text templates
 */
app.get("/api/texts", async (req, res) => {
  fs.readFile(
    path.join(__dirname, "./json/texts.json"),
    "utf8",
    (err, jsonString) => {
      if (err) {
        console.error(err);
        res.send(null);
        return;
      }
      const { ps, pi, kw } = req.query;
      res.send(
        paginateArrayWithFilter(JSON.parse(jsonString).data, +ps, +pi, kw)
      );
    }
  );
});

/**
 * Search text keywords
 */
app.get("/api/text-suggestion", async (req, res) => {
  fs.readFile(
    path.join(__dirname, "./json/texts.json"),
    "utf8",
    (err, jsonString) => {
      if (err) {
        console.error(err);
        res.send(null);
        return;
      }
      const rs = searchKeywords(req.query.kw, JSON.parse(jsonString).data);
      res.send(rs.map((kw, idx) => ({ id: idx + 1, name: kw })));
    }
  );
});

/**
 * Search frames
 */
app.get("/api/frames", async (req, res) => {
  fs.readFile(
    path.join(__dirname, "./json/frames.json"),
    "utf8",
    (err, jsonString) => {
      if (err) {
        console.error(err);
        res.send(null);
        return;
      }
      const { ps, pi, kw } = req.query;
      res.send(
        paginateArrayWithFilter(JSON.parse(jsonString).data, +ps, +pi, kw)
      );
    }
  );
});

/**
 * Search frame keywords
 */
app.get("/api/frame-suggestion", async (req, res) => {
  fs.readFile(
    path.join(__dirname, "./json/frames.json"),
    "utf8",
    (err, jsonString) => {
      if (err) {
        console.error(err);
        res.send(null);
        return;
      }
      const rs = searchKeywords(req.query.kw, JSON.parse(jsonString).data);
      res.send(rs.map((kw, idx) => ({ id: idx + 1, name: kw })));
    }
  );
});

/**
 * Search shapes
 */
app.get("/api/shapes", async (req, res) => {
  fs.readFile(
    path.join(__dirname, "./json/shapes.json"),
    "utf8",
    (err, jsonString) => {
      if (err) {
        console.error(err);
        res.send(null);
        return;
      }
      const { ps, pi, kw } = req.query;
      res.send(
        paginateArrayWithFilter(JSON.parse(jsonString).data, +ps, +pi, kw)
      );
    }
  );
});

/**
 * Search shape keywords
 */
app.get("/api/shape-suggestion", async (req, res) => {
  fs.readFile(
    path.join(__dirname, "./json/shapes.json"),
    "utf8",
    (err, jsonString) => {
      if (err) {
        console.error(err);
        res.send(null);
        return;
      }
      const rs = searchKeywords(req.query.kw, JSON.parse(jsonString).data);
      res.send(rs.map((kw, idx) => ({ id: idx + 1, name: kw })));
    }
  );
});

/**
 * Search images
 */
app.get("/api/images", async (req, res) => {
  fs.readFile(
    path.join(__dirname, "./json/images.json"),
    "utf8",
    (err, jsonString) => {
      if (err) {
        console.error(err);
        res.send(null);
        return;
      }
      const { ps, pi, kw } = req.query;
      res.send(
        paginateArrayWithFilter(JSON.parse(jsonString).data, +ps, +pi, kw)
      );
    }
  );
});

/**
 * Search image keywords
 */
app.get("/api/image-suggestion", async (req, res) => {
  fs.readFile(
    path.join(__dirname, "./json/images.json"),
    "utf8",
    (err, jsonString) => {
      if (err) {
        console.error(err);
        res.send(null);
        return;
      }
      const rs = searchKeywords(req.query.kw, JSON.parse(jsonString).data);
      res.send(rs.map((kw, idx) => ({ id: idx + 1, name: kw })));
    }
  );
});

app.listen(4000, () => {
  console.log("Server has started! Open https://canva-editor-api.vercel.app");
});