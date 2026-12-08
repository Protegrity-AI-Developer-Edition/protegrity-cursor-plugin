'use strict';

/**
 * Integration tests for tools/src/scan/run.js
 * Requires the Discovery API running on localhost:8580.
 *
 * Run: npm test -- --testPathPattern=scan
 */

const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { scanFile } = require('../../src/scan/run');

const FIXTURES_DIR = path.join(os.tmpdir(), 'scan-test-fixtures');

beforeAll(() => {
  fs.mkdirSync(FIXTURES_DIR, { recursive: true });
});

afterAll(() => {
  fs.rmSync(FIXTURES_DIR, { recursive: true, force: true });
});

function writeFixture(filename, content) {
  const filePath = path.join(FIXTURES_DIR, filename);
  fs.writeFileSync(filePath, content, 'utf8');
  return filePath;
}

// ─── JavaScript ──────────────────────────────────────────────────────────────

describe('JavaScript (.js)', () => {
  test('detects PII in hardcoded user data', async () => {
    const file = writeFixture('users.js', `
const users = [
  { name: "John Smith", email: "john.smith@gmail.com", ssn: "123-45-6789" },
  { name: "Maria Garcia", phone: "917-555-0141" }
];
module.exports = users;
`);
    const result = await scanFile(file);
    expect(result.ok).toBe(true);
    expect(result.entities_found).toContain('EMAIL_ADDRESS');
    expect(result.entities_found).toContain('SOCIAL_SECURITY_ID');
  }, 15000);

  test('detects email in console.log statement', async () => {
    const file = writeFixture('logger.js', `
function handleRequest(user) {
  console.log("Processing request for user: alice.jones@company.com");
  console.log("Contact: 212-555-0199");
  return { status: "ok" };
}
`);
    const result = await scanFile(file);
    expect(result.ok).toBe(true);
    expect(result.entities_found).toContain('EMAIL_ADDRESS');
  }, 15000);
});

// ─── TypeScript ──────────────────────────────────────────────────────────────

describe('TypeScript (.ts)', () => {
  test('detects PII in interface mock data', async () => {
    const file = writeFixture('mock-data.ts', `
interface User {
  name: string;
  email: string;
  ssn: string;
}

const testUsers: User[] = [
  { name: "Patricia Gomez", email: "patricia.gomez@example.com", ssn: "456-78-9012" },
  { name: "Robert Chen", email: "robert.chen@test.org", ssn: "789-01-2345" },
];

export default testUsers;
`);
    const result = await scanFile(file);
    expect(result.ok).toBe(true);
    expect(result.entities_found).toContain('EMAIL_ADDRESS');
    expect(result.entities_found).toContain('SOCIAL_SECURITY_ID');
    expect(result.entities.filter(e => e.type === 'EMAIL_ADDRESS').length).toBeGreaterThanOrEqual(2);
  }, 15000);
});

// ─── Python ──────────────────────────────────────────────────────────────────

describe('Python (.py)', () => {
  test('detects PII in Python dict', async () => {
    const file = writeFixture('config.py', `
DATABASE_CONFIG = {
    "admin_email": "admin@internal.protegrity.com",
    "support_phone": "800-555-1234",
    "test_ssn": "321-54-9876",
}

def get_user():
    return {"name": "Jane Doe", "credit_card": "4111-1111-1111-1111"}
`);
    const result = await scanFile(file);
    expect(result.ok).toBe(true);
    expect(result.entities_found).toContain('EMAIL_ADDRESS');
  }, 15000);

  test('detects PII in Python f-string log', async () => {
    const file = writeFixture('app.py', `
import logging

def process_payment(user):
    logging.info(f"Payment processed for user email: sarah.wilson@payments.io, phone: 415-555-7890")
    logging.debug(f"Card ending: 4242-4242-4242-4242")
    return True
`);
    const result = await scanFile(file);
    expect(result.ok).toBe(true);
    expect(result.entities_found).toContain('EMAIL_ADDRESS');
  }, 15000);
});

// ─── Java ────────────────────────────────────────────────────────────────────

describe('Java (.java)', () => {
  test('detects PII in Java constants', async () => {
    const file = writeFixture('UserService.java', `
public class UserService {
    private static final String ADMIN_EMAIL = "sysadmin@corp.example.com";
    private static final String TEST_SSN = "111-22-3333";
    private static final String SUPPORT_PHONE = "888-555-0100";

    public User getTestUser() {
        return new User("Bob Martin", "bob.martin@dev.io", "555-12-4444");
    }
}
`);
    const result = await scanFile(file);
    expect(result.ok).toBe(true);
    expect(result.entities_found).toContain('EMAIL_ADDRESS');
    expect(result.entities_found).toContain('SOCIAL_SECURITY_ID');
  }, 15000);
});

// ─── Go ──────────────────────────────────────────────────────────────────────

describe('Go (.go)', () => {
  test('detects PII in Go struct literals', async () => {
    const file = writeFixture('main.go', `
package main

type Contact struct {
    Name  string
    Email string
    Phone string
    SSN   string
}

var testContacts = []Contact{
    {Name: "Alice Walker", Email: "alice.walker@startup.io", Phone: "650-555-0142", SSN: "222-33-4444"},
    {Name: "David Kim", Email: "david.kim@enterprise.com", Phone: "310-555-0198", SSN: "555-66-7777"},
}

func main() {
    fmt.Println("Loaded contacts:", testContacts[0].Email)
}
`);
    const result = await scanFile(file);
    expect(result.ok).toBe(true);
    expect(result.entities_found).toContain('EMAIL_ADDRESS');
    expect(result.entities_found).toContain('SOCIAL_SECURITY_ID');
  }, 15000);
});

// ─── Ruby ────────────────────────────────────────────────────────────────────

describe('Ruby (.rb)', () => {
  test('detects PII in Ruby hash', async () => {
    const file = writeFixture('seeds.rb', `
users = [
  { name: "Emily Zhang", email: "emily.zhang@school.edu", phone: "503-555-0167", ssn: "333-44-5555" },
  { name: "Carlos Rivera", email: "carlos.r@hospital.org", phone: "713-555-0123" }
]

users.each do |u|
  puts "Seeding user: #{u[:email]}"
  User.create!(u)
end
`);
    const result = await scanFile(file);
    expect(result.ok).toBe(true);
    expect(result.entities_found).toContain('EMAIL_ADDRESS');
  }, 15000);
});

// ─── Rust ────────────────────────────────────────────────────────────────────

describe('Rust (.rs)', () => {
  test('detects PII in Rust string literals', async () => {
    const file = writeFixture('main.rs', `
fn main() {
    let admin_email = "ops-team@infra.protegrity.com";
    let test_ssn = "999-88-7777";
    let phone = "202-555-0175";

    println!("Admin: {}, SSN: {}, Phone: {}", admin_email, test_ssn, phone);
}
`);
    const result = await scanFile(file);
    expect(result.ok).toBe(true);
    expect(result.entities_found).toContain('EMAIL_ADDRESS');
  }, 15000);
});

// ─── Shell / Bash ────────────────────────────────────────────────────────────

describe('Shell (.sh)', () => {
  test('detects PII in shell variables', async () => {
    const file = writeFixture('deploy.sh', `
#!/bin/bash
ADMIN_EMAIL="devops@company.internal"
DB_PASSWORD="SuperSecret123!"
API_KEY="sk-ant-api03-xyzABCdef123456"
PHONE="917-555-0200"
SSN="444-55-6666"

echo "Deploying as $ADMIN_EMAIL"
curl -H "Authorization: Bearer $API_KEY" https://api.example.com/deploy
`);
    const result = await scanFile(file);
    expect(result.ok).toBe(true);
    expect(result.entities_found).toContain('EMAIL_ADDRESS');
  }, 15000);
});

// ─── YAML ────────────────────────────────────────────────────────────────────

describe('YAML (.yml)', () => {
  test('detects PII in config YAML', async () => {
    const file = writeFixture('config.yml', `
database:
  host: db.internal.com
  user: admin@db.protegrity.com
  password: "P@ssw0rd123"

notifications:
  admin_email: alerts@company.com
  sms_phone: "617-555-0188"

test_data:
  ssn: "777-88-9999"
  credit_card: "4532-1234-5678-9012"
`);
    const result = await scanFile(file);
    expect(result.ok).toBe(true);
    expect(result.entities_found).toContain('EMAIL_ADDRESS');
  }, 15000);
});

// ─── Dockerfile ──────────────────────────────────────────────────────────────

describe('Dockerfile', () => {
  test('detects PII in Dockerfile ENV', async () => {
    const file = writeFixture('Dockerfile', `
FROM node:18-alpine
WORKDIR /app

ENV ADMIN_EMAIL=admin@example.com
ENV DB_CONNECTION="postgresql://user:pass123@db.host.com:5432/mydb"
ENV API_SECRET="sk-live-abc123def456"

COPY . .
RUN npm install
CMD ["node", "server.js"]
`);
    const result = await scanFile(file);
    expect(result.ok).toBe(true);
    expect(result.entities_found).toContain('EMAIL_ADDRESS');
  }, 15000);
});

// ─── Markdown ────────────────────────────────────────────────────────────────

describe('Markdown (.md)', () => {
  test('detects PII in documentation', async () => {
    const file = writeFixture('onboarding.md', `
# New Employee Onboarding

Contact HR at hr@company.com or call 800-555-9876.

## Test Accounts

| Name | Email | SSN |
|------|-------|-----|
| Test User 1 | test.user1@dev.internal | 123-45-6789 |
| Test User 2 | test.user2@dev.internal | 987-65-4321 |
`);
    const result = await scanFile(file);
    expect(result.ok).toBe(true);
    expect(result.entities_found).toContain('EMAIL_ADDRESS');
    expect(result.entities_found).toContain('SOCIAL_SECURITY_ID');
  }, 15000);
});

// ─── C / C++ ─────────────────────────────────────────────────────────────────

describe('C/C++ (.c, .cpp, .h)', () => {
  test('detects PII in C header defines', async () => {
    const file = writeFixture('config.h', `
#ifndef CONFIG_H
#define CONFIG_H

#define ADMIN_EMAIL "root@internal.server.com"
#define TEST_SSN "111-22-3333"
#define SUPPORT_PHONE "415-555-0101"
#define API_KEY "AKIAIOSFODNN7EXAMPLE"

#endif
`);
    const result = await scanFile(file);
    expect(result.ok).toBe(true);
    expect(result.entities_found).toContain('EMAIL_ADDRESS');
  }, 15000);
});

// ─── SQL ─────────────────────────────────────────────────────────────────────

describe('SQL (.sql)', () => {
  test('detects PII in SQL INSERT statements', async () => {
    const file = writeFixture('seed.sql', `
INSERT INTO users (name, email, ssn, phone) VALUES
  ('John Doe', 'john.doe@example.com', '123-45-6789', '917-555-0100'),
  ('Jane Smith', 'jane.smith@test.org', '987-65-4321', '212-555-0200');

INSERT INTO admins (email, role) VALUES
  ('superadmin@company.com', 'root');
`);
    const result = await scanFile(file);
    expect(result.ok).toBe(true);
    expect(result.entities_found).toContain('EMAIL_ADDRESS');
    expect(result.entities_found).toContain('SOCIAL_SECURITY_ID');
  }, 15000);
});

// ─── Edge cases ──────────────────────────────────────────────────────────────

describe('Edge cases', () => {
  test('empty file returns zero entities', async () => {
    const file = writeFixture('empty.txt', '');
    const result = await scanFile(file);
    expect(result.ok).toBe(true);
    expect(result.entity_count).toBe(0);
  }, 15000);

  test('file with no PII returns empty entities', async () => {
    const file = writeFixture('clean.js', `
function add(a, b) {
  return a + b;
}

const PI = 3.14159;
const greeting = "Hello, world!";
module.exports = { add, PI, greeting };
`);
    const result = await scanFile(file);
    expect(result.ok).toBe(true);
    expect(result.entity_count).toBe(0);
  }, 15000);

  test('non-existent file throws error', async () => {
    await expect(scanFile('/tmp/does-not-exist-xyz.js')).rejects.toThrow('File not found');
  });

  test('large file with repeated PII chunks correctly', async () => {
    const line = 'Contact: user@example.com, SSN: 111-22-3333, Phone: 555-123-4567\n';
    const content = line.repeat(200);
    const file = writeFixture('large.log', content);
    const result = await scanFile(file);
    expect(result.ok).toBe(true);
    expect(result.chunks_processed).toBeGreaterThan(1);
    expect(result.entities_found).toContain('EMAIL_ADDRESS');
  }, 30000);

  test('binary-looking content does not crash', async () => {
    const file = writeFixture('mixed.dat', 
      'Header: admin@server.com\n' + 
      '\x00\x01\x02\x03\x04\x05\n' +
      'Footer: 123-45-6789\n'
    );
    const result = await scanFile(file);
    expect(result.ok).toBe(true);
  }, 15000);
});
