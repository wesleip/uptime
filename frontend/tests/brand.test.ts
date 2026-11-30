import { test } from "node:test";
import assert from "node:assert/strict";
import { parseBrandConfig, resolveBrandAsset, shade } from "../src/config/brand.ts";

test("shade escurece e clareia mantendo o formato hex", () => {
  assert.equal(shade("#6366F1", 0.82), "#5154c6");
  assert.equal(shade("#6366F1", 1.35), "#9a9cf6");
  assert.equal(shade("#fff", 0.5), "#808080");
});

test("shade devolve a cor original se o hex for inválido", () => {
  assert.equal(shade("not-a-color", 0.8), "not-a-color");
});

test("parseBrandConfig usa os padrões quando o arquivo está vazio ou inválido", () => {
  assert.equal(parseBrandConfig(null).name, "Uptime Monitor");
  assert.equal(parseBrandConfig({}).primaryColor, "#6366F1");
});

test("parseBrandConfig lê os campos do arquivo", () => {
  const cfg = parseBrandConfig({
    name: "Meu Monitor",
    primaryColor: "#00FF00",
    logo: "logo.svg",
    logoDark: "logo-dark.svg",
    icon: "icon.png",
  });
  assert.equal(cfg.name, "Meu Monitor");
  assert.equal(cfg.primaryColor, "#00FF00");
  assert.equal(cfg.logo, "logo.svg");
  assert.equal(cfg.logoDark, "logo-dark.svg");
  assert.equal(cfg.icon, "icon.png");
});

test("parseBrandConfig ignora campos que não são string", () => {
  const cfg = parseBrandConfig({ name: 42, primaryColor: "#00FF00" });
  assert.equal(cfg.name, "Uptime Monitor");
  assert.equal(cfg.primaryColor, "#00FF00");
});

test("resolveBrandAsset mantém URLs absolutas e resolve relativas em /brand", () => {
  assert.equal(resolveBrandAsset("logo.svg"), "/brand/logo.svg");
  assert.equal(resolveBrandAsset("/custom/logo.svg"), "/custom/logo.svg");
  assert.equal(resolveBrandAsset("https://cdn.example.com/logo.svg"), "https://cdn.example.com/logo.svg");
});
