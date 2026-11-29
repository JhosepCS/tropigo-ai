import * as https from "https";
import * as fs from "fs";
import * as querystring from "querystring";

const query = `[out:json][timeout:35];
(
  node["amenity"](-17.065,-64.895,-17.015,-64.835);
  node["shop"](-17.065,-64.895,-17.015,-64.835);
  node["tourism"](-17.065,-64.895,-17.015,-64.835);
  node["place"](-17.065,-64.895,-17.015,-64.835);
  node["healthcare"](-17.065,-64.895,-17.015,-64.835);
  way["highway"](-17.065,-64.895,-17.015,-64.835);
  way["amenity"](-17.065,-64.895,-17.015,-64.835);
  way["tourism"](-17.065,-64.895,-17.015,-64.835);
  way["building"](-17.065,-64.895,-17.015,-64.835);
);
out center tags;
`;

const postData = querystring.stringify({ data: query });
const options = {
  hostname: "overpass-api.de",
  port: 443,
  path: "/api/interpreter",
  method: "POST",
  headers: {
    "Content-Type": "application/x-www-form-urlencoded",
    "Content-Length": Buffer.byteLength(postData),
    "User-Agent": "TropiGO-Ivirgarzama/2.0",
  },
};

const req = https.request(options, (res) => {
  let body = "";
  res.on("data", (chunk) => (body += chunk));
  res.on("end", () => {
    try {
      const data = JSON.parse(body);
      console.log("Total fetched:", data.elements?.length || 0);
      const withName = (data.elements || []).filter((e: any) => e.tags && e.tags.name);
      console.log("With name:", withName.length);
      fs.writeFileSync("scripts/overpass-scan-raw.json", JSON.stringify(data.elements, null, 2));
      console.log("Saved to scripts/overpass-scan-raw.json");
    } catch (e: any) {
      console.error("Parse error:", e.message, body.slice(0, 300));
    }
  });
});

req.on("error", (e) => console.error("Req error:", e.message));
req.write(postData);
req.end();
