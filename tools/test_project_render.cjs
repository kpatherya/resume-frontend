const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

function element(tagName) {
  return {
    tagName,
    children: [],
    append(...children) { this.children.push(...children); },
  };
}

const document = {
  createElement: element,
  createTextNode: (text) => ({ text }),
  body: { dataset: {} },
};
const context = vm.createContext({ document, fetch: () => new Promise(() => {}) });
vm.runInContext(fs.readFileSync(path.join(__dirname, "../public/project.js"), "utf8"), context);

test("detail text renders emphasis without interpreting HTML", () => {
  const container = element("p");
  context.renderDetailText(container, "Before **important <text>** and **more** after.");
  assert.deepEqual(container.children.map((child) => [child.tagName || "text", child.textContent || child.text]), [
    ["text", "Before "],
    ["strong", "important <text>"],
    ["text", " and "],
    ["strong", "more"],
    ["text", " after."],
  ]);
});

test("plain text and unmatched markers remain unchanged", () => {
  for (const text of ["Plain text.", "An **unmatched marker.", "Empty **** markers."]) {
    const container = element("p");
    context.renderDetailText(container, text);
    assert.deepEqual(container.children, [{ text }]);
  }
});

test("list items render emphasis", () => {
  const container = element("section");
  context.renderList(container, ["**Step:** Do the work."], true);
  const list = container.children[0];
  assert.equal(list.tagName, "ol");
  assert.equal(list.children[0].children[0].tagName, "strong");
  assert.equal(list.children[0].children[0].textContent, "Step:");
});

test("project footer shows the month of the latest commit", () => {
  const footer = element("div");
  document.querySelector = (selector) => (selector === ".site-footer > div" ? footer : null);
  context.renderProjectLastUpdated({ date: "2027-01-04T09:00:00-05:00", label: "January 2027" });
  const line = footer.children[0];
  assert.equal(line.className, "last-updated");
  assert.equal(line.textContent, "Last updated ");
  assert.equal(line.children[0].tagName, "time");
  assert.equal(line.children[0].textContent, "January 2027");
  assert.equal(line.children[0].dateTime, "2027-01-04T09:00:00-05:00");
});

test("project footer stays unchanged without a date", () => {
  const footer = element("div");
  document.querySelector = () => footer;
  context.renderProjectLastUpdated(undefined);
  assert.equal(footer.children.length, 0);
});
