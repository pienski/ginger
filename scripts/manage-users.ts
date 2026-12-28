import { db } from "../lib/db";
import { users, families } from "../lib/db/schema";
import { eq } from "drizzle-orm";
import { createInterface } from "readline";
import { Writable } from "stream";
import { createUser, findUserByEmail, setPassword } from "../lib/accounts";
import { deleteFamily, deleteUser } from "../lib/admin";

const args = process.argv.slice(2);

// Asked for interactively, so passwords don't end up in the shell history.
function askPassword(): Promise<string> {
  return new Promise((resolve) => {
    process.stdout.write("Password (input is hidden): ");
    const hidden = new Writable({ write: (_chunk, _encoding, done) => done() });
    const input = createInterface({
      input: process.stdin,
      output: hidden,
      terminal: process.stdin.isTTY,
    });
    input.on("SIGINT", () => process.exit(130));
    input.question("", (answer) => {
      input.close();
      process.stdout.write("\n");
      resolve(answer);
    });
  });
}

async function requireUser(email: string) {
  const user = await findUserByEmail(email);
  if (!user) throw new Error(`User with email '${email}' not found.`);
  return user;
}

async function printUsage() {
  console.log(`
Usage:
  npm run manage-users <command> [options]

Users:
  list-users                                                 List all users
  create-user <email> <name> <familyId>                      Create a new user (asks for a password)
  update-user-password <email>                               Set a new password and end all sessions
  set-admin <email> <yes|no>                                 Allow or stop managing users in the app
  delete-user <email>                                        Delete a user

Families:
  list-families                                              List all families
  create-family <name> [appName]                             Create a new family (appName defaults to 'Ginger')
  update-family <id> <name> [appName]                        Update a family's name/appName
  delete-family <id>                                         Delete a family (only if it is empty)
`);
  process.exit(1);
}

async function main() {
  if (args.length === 0) {
    await printUsage();
  }

  const command = args[0];

  try {
    switch (command) {
      // --- USERS ---
      case "list-users": {
        const allUsers = await db.query.users.findMany({
          with: { family: true }
        });
        console.log(`Found ${allUsers.length} users:`);
        allUsers.forEach(u => {
          console.log(`- ${u.name} <${u.email}> (ID: ${u.id})`);
          console.log(`  Family: ${u.family?.name || 'N/A'} (Family ID: ${u.familyId})`);
        });
        break;
      }
      
      case "create-user": {
        const [, email, name, familyId] = args;
        if (!email || !name || !familyId || args.length > 4) {
          console.log("Usage: create-user <email> <name> <familyId>");
          process.exit(1);
        }

        const family = await db.query.families.findFirst({ where: eq(families.id, familyId) });
        if (!family) throw new Error(`Family with ID '${familyId}' does not exist.`);

        const user = await createUser({ email, name, password: await askPassword(), familyId });
        console.log(`✅ Successfully created user: ${user.name} <${user.email}> in family '${family.name}'`);
        break;
      }

      case "update-user-password": {
        const [, email] = args;
        if (!email || args.length > 2) {
          console.log("Usage: update-user-password <email>");
          process.exit(1);
        }

        const user = await requireUser(email);
        await setPassword(user.id, await askPassword());
        console.log(`✅ Successfully updated password for user: ${user.email}`);
        break;
      }

      case "set-admin": {
        const [, email, value] = args;
        if (!email || !["yes", "no"].includes(value)) {
          console.log("Usage: set-admin <email> <yes|no>");
          process.exit(1);
        }

        const user = await requireUser(email);
        await db.update(users).set({ isAdmin: value === "yes" }).where(eq(users.id, user.id));
        console.log(`✅ ${user.email} is ${value === "yes" ? "now" : "no longer"} an admin`);
        break;
      }

      case "delete-user": {
        const [, email] = args;
        if (!email) {
          console.log("Usage: delete-user <email>");
          process.exit(1);
        }

        const user = await requireUser(email);
        await deleteUser(user.id);
        console.log(`✅ Successfully deleted user: ${user.email}`);
        break;
      }

      // --- FAMILIES ---
      case "list-families": {
        const allFamilies = await db.query.families.findMany();
        console.log(`Found ${allFamilies.length} families:`);
        allFamilies.forEach(f => {
          console.log(`- ID: ${f.id}`);
          console.log(`  Name: ${f.name}`);
          console.log(`  App Name: ${f.appName}`);
        });
        break;
      }
      
      case "create-family": {
        const [, name, appName = "Ginger"] = args;
        if (!name) {
          console.error("Error: Missing arguments for create-family.");
          console.log("Usage: create-family <name> [appName]");
          process.exit(1);
        }

        const result = await db.insert(families).values({
          name,
          appName
        }).returning();
        
        console.log(`✅ Successfully created family: '${result[0].name}' with ID: ${result[0].id}`);
        break;
      }

      case "update-family": {
        const [, id, name, appName] = args;
        if (!id || !name) {
          console.error("Error: Missing arguments for update-family.");
          console.log("Usage: update-family <id> <name> [appName]");
          process.exit(1);
        }

        const updateData: Partial<{ name: string; appName: string; updated_at: Date }> = { 
          name, 
          updated_at: new Date() 
        };
        if (appName) {
          updateData.appName = appName;
        }

        const result = await db.update(families)
          .set(updateData)
          .where(eq(families.id, id))
          .returning();

        if (result.length > 0) {
          console.log(`✅ Successfully updated family: '${result[0].name}'`);
        } else {
          console.log(`Error: Family with ID '${id}' not found.`);
        }
        break;
      }

      case "delete-family": {
        const [, id] = args;
        if (!id) {
          console.error("Error: Missing argument for delete-family.");
          console.log("Usage: delete-family <id>");
          process.exit(1);
        }

        await deleteFamily(id);
        console.log(`✅ Successfully deleted family with ID: ${id}`);
        break;
      }

      default:
        console.error(`Unknown command: ${command}`);
        await printUsage();
    }
  } catch (error) {
    console.error("❌", error instanceof Error ? error.message : error);
    process.exit(1);
  }
  
  process.exit(0);
}

main();
