import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

/**
 * Static verification test suite for the "Dirty Dozen" security invariants
 * encoded in firestore.rules and synchronized with firebase-blueprint.json.
 */
const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const draftPath = path.resolve(process.cwd(), 'DRAFT_firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');

function readActiveRules(): string {
  if (fs.existsSync(rulesPath)) return fs.readFileSync(rulesPath, 'utf8');
  return fs.readFileSync(draftPath, 'utf8');
}

test('Firestore rules enforce default-deny catch-all and rules_version 2', () => {
  const rules = readActiveRules();
  assert.match(rules, /rules_version\s*=\s*'2'/);
  assert.match(rules, /match\s+\/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('Firestore rules enforce email_verified, strict IDs, Master Gate, and blueprint size limits', () => {
  const rules = readActiveRules();
  const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));

  // Email spoofing guard
  assert.match(rules, /request\.auth\.token\.email_verified\s*==\s*true/);
  // ID poisoning guard
  assert.match(rules, /id\.matches\('\^\[a-zA-Z0-9_\\\\-\]\+\$'\)/);
  // Master gate parent check on schedules subcollection
  assert.match(rules, /exists\(\/databases\/\$\(database\)\/documents\/users\/\$\(userId\)\)/);
  // Temporal integrity & immutability
  assert.match(rules, /incoming\(\)\.createdAt\s*==\s*request\.time/);
  assert.match(rules, /incoming\(\)\.updatedAt\s*==\s*request\.time/);
  assert.match(rules, /incoming\(\)\.ownerId\s*==\s*existing\(\)\.ownerId/);
  // Array bounds (Denial-of-Wallet guard)
  assert.match(rules, /data\.rows\.size\(\)\s*<=\s*100/);
  assert.match(rules, /data\.standbyPool\.size\(\)\s*<=\s*200/);
  // Secure list query check
  assert.match(rules, /resource\.data\.ownerId\s*==\s*request\.auth\.uid/);
  // Validation synchronicity with blueprint maxLength constants
  assert.equal(blueprint.entities.DailyScheduleDoc.properties.documentTitle.maxLength, 160);
  assert.match(rules, /data\.documentTitle\.size\(\)\s*<=\s*160/);
  assert.equal(blueprint.entities.DailyScheduleDoc.properties.targetDate.pattern, '^[0-9]{4}-[0-9]{2}-[0-9]{2}$');
  assert.match(rules, /data\.targetDate\.matches\('\^\[0-9\]\{4\}-\[0-9\]\{2\}-\[0-9\]\{2\}\$'\)/);
});
