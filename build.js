const fs = require("fs");
const path = require("path");

const apiBaseUrl = process.env.MODAL_API_URL;

if (!apiBaseUrl) {
    throw new Error("Set MODAL_API_URL to your deployed Modal app URL.");
}

let parsedApiUrl;
try {
    parsedApiUrl = new URL(apiBaseUrl);
} catch {
    throw new Error("MODAL_API_URL must be a valid HTTPS URL.");
}

if (
    parsedApiUrl.protocol !== "https:" ||
    parsedApiUrl.pathname !== "/" ||
    parsedApiUrl.search ||
    parsedApiUrl.hash ||
    parsedApiUrl.username ||
    parsedApiUrl.password
) {
    throw new Error("MODAL_API_URL must be an HTTPS origin without a path.");
}

const frontendDir = path.join(__dirname, "Frontend");
const outputDir = path.join(__dirname, "dist");
fs.mkdirSync(outputDir, { recursive: true });

for (const file of ["index.html", "script.js", "style.css"]) {
    let contents = fs.readFileSync(path.join(frontendDir, file), "utf8");

    if (file === "index.html") {
        contents = contents.split("/static/").join("/");
        const scriptTag = '<script src="/script.js"></script>';
        if (!contents.includes(scriptTag)) {
            throw new Error("Could not find the frontend script tag in index.html.");
        }
        contents = contents.replace(
            scriptTag,
            '<script src="/api-config.js"></script>\n    ' + scriptTag
        );
    }

    fs.writeFileSync(path.join(outputDir, file), contents);
}

fs.writeFileSync(
    path.join(outputDir, "api-config.js"),
    `window.PDF_API_BASE_URL = ${JSON.stringify(parsedApiUrl.origin)};\n`
);
