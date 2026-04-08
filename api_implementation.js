const express = require('express');
const router = express.Router();

/**
 * GET /api/companies/:company_id/alerts/low-stock
 * 
 * Fetches low stock alerts for a given company.
 * 
 * Business Rules Handled:
 * 1. Threshold varies by product_type.
 * 2. Only alert for products with recent sales activity (sold in the last 30 days).
 * 3. Handle multiple warehouses per company.
 * 4. Include supplier info.
 */
router.get('/api/companies/:company_id/alerts/low-stock', async (req, res) => {
    try {
        const { company_id } = req.params;

        // Note: db.query is a mocked method. In reality, this would use pg, knex.js, or Prisma.
        
        // 1. Fetch threshold configurations (could be stored in a DB, hardcoded here for assumption)
        const typeThresholds = {
            'electronics': 50,
            'apparel': 20,
            'default': 10
        };

        // 2. Main Query Description:
        // We join Company -> Warehouses -> Inventory -> Products -> Suppliers.
        // We filter by company_id.
        // We use an EXISTS subquery to check `inventory_transactions` for recent sales ('SALE') within 30 days.
        const query = `
            SELECT 
                p.id as product_id,
                p.name as product_name,
                p.sku,
                p.product_type,
                w.id as warehouse_id,
                w.name as warehouse_name,
                i.quantity as current_stock,
                s.id as supplier_id,
                s.name as supplier_name,
                s.contact_email
            FROM warehouses w
            JOIN inventory i ON w.id = i.warehouse_id
            JOIN products p ON i.product_id = p.id
            LEFT JOIN suppliers s ON p.supplier_id = s.id
            WHERE w.company_id = $1
            AND EXISTS (
                SELECT 1 FROM inventory_transactions it
                WHERE it.inventory_id = i.id 
                AND it.reason = 'SALE'
                AND it.created_at >= NOW() - INTERVAL '30 days'
            )
        `;

        // Execution of the query (Mocked)
        // const rawResults = await db.query(query, [company_id]);
        
        // Mock data for demonstration purposes
        const rawResults = {
            rows: [
                {
                    product_id: 123,
                    product_name: "Widget A",
                    sku: "WID-001",
                    product_type: "apparel",
                    warehouse_id: 456,
                    warehouse_name: "Main Warehouse",
                    current_stock: 5,
                    supplier_id: 789,
                    supplier_name: "Supplier Corp",
                    contact_email: "orders@supplier.com"
                }
            ]
        };

        // 3. Post-process to apply category-specific thresholds and calculate metrics
        const alerts = [];
        
        for (const row of rawResults.rows) {
            const threshold = typeThresholds[row.product_type] || typeThresholds['default'];
            
            // Check if stock is actually below threshold
            if (row.current_stock < threshold) {
                
                // Assuming a static calculation for days_until_stockout for simplicity
                // Real implementation would calculate average sales velocity to estimate this
                const days_until_stockout = Math.max(0, row.current_stock * 2); // mockup logic

                alerts.push({
                    product_id: row.product_id,
                    product_name: row.product_name,
                    sku: row.sku,
                    warehouse_id: row.warehouse_id,
                    warehouse_name: row.warehouse_name,
                    current_stock: row.current_stock,
                    threshold: threshold,
                    days_until_stockout: days_until_stockout,
                    supplier: {
                        id: row.supplier_id,
                        name: row.supplier_name,
                        contact_email: row.contact_email
                    }
                });
            }
        }

        res.status(200).json({
            alerts: alerts,
            total_alerts: alerts.length
        });

    } catch (error) {
        console.error("Error fetching low stock alerts:", error);
        res.status(500).json({ error: "Internal server error" });
    }
});

module.exports = router;
