import { getTenantDb } from './db.js';

const db = getTenantDb(2);
db.run(
    "UPDATE scheduled_jobs SET schedule_type = 'once', cron_expression = NULL, is_active = 0 WHERE id = 3",
    function(err) {
        if (err) console.error(err);
        else console.log("Updated Job #3 to completed one-time post, changes:", this.changes);
    }
);
