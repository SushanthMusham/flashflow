const amqp = require('amqplib');
const { Client } = require('pg'); // Import Postgres

// Database Connection
const pgClient = new Client({
    connectionString: 'postgres://admin:password123@localhost:5432/flashflow'
});

async function startWorker() {
    try {
        // Connect to DB and Queue
        await pgClient.connect();
        console.log('🔌 Connected to Postgres');

        const connection = await amqp.connect('amqp://localhost');
        const channel = await connection.createChannel();
        await channel.assertQueue('orders');

        console.log('👷 Worker waiting for orders...');

        channel.consume('orders', async (data) => {
            if (data) {
                const order = JSON.parse(data.content.toString());
                console.log(`[PROCESSING] Saving order for ${order.userId}...`);

                try {
                    // --- THE VISA STEP: SQL INSERT ---
                    const query = 'INSERT INTO orders (user_id, item, price) VALUES ($1, $2, $3)';
                    const values = [order.userId, order.item, order.price];
                    
                    await pgClient.query(query, values);
                    
                    console.log(`✅ [SAVED] Order for ${order.userId} is safe in Postgres.`);
                    
                    // Acknowledge (Delete from queue only after DB save succeeds)
                    channel.ack(data);
                } catch (err) {
                    console.error('❌ DB Save Failed:', err);
                    // If DB fails, we DO NOT ack. The message stays in queue to be retried.
                }
            }
        });

    } catch (error) {
        console.error(error);
    }
}

startWorker();