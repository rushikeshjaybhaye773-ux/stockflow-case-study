# StockFlow Inventory Management System - Case Study

## Part 1: Code Review & Debugging

### Identified Issues & Impact
1. **Lack of Transaction Atomicity (Critical):**
   - *Issue*: There are two separate `db.session.commit()` calls. If the second commit (for `Inventory`) fails, the `Product` is already saved in the database without any initial inventory record.
   - *Impact*: Leads to orphaned product records and inconsistent data states in production.
2. **Missing Input Validation & Error Handling (High):**
   - *Issue*: Accessing `data['name']` directly will throw a `KeyError` string if 'name' is missing, crashing the application with a 500 error. There's no validation for field types (e.g., price being a decimal/positive).
   - *Impact*: Poor user experience and potential for invalid data to pollute the database. A malicious or malformed request can break the endpoint.
3. **Database Schema Flaw in Product Model (Medium):**
   - *Issue*: The `Product` model instantiation includes `warehouse_id`. If products can exist in multiple warehouses (as stated in requirements), a product should not have a hardcoded 1-to-1 or N-to-1 relationship with a warehouse. The relationship should be handled primarily through the `Inventory` model.
   - *Impact*: Makes it impossible to accurately track a single product across multiple warehouses.
4. **Unhandled SKU Uniqueness Constraints (Medium):**
   - *Issue*: SKUs must be unique based on requirements. If a duplicate SKU is submitted, `db.session.add(product)` might throw an integrity error at the database level.
   - *Impact*: Returns a 500 internal server error instead of a graceful 400 Bad Request to the client advising them to use a different SKU.

### Corrected Implementation

```python
@app.route('/api/products', methods=['POST'])
def create_product():
    data = request.json
    
    # 1. Validation & Optional Fields
    required_fields = ['name', 'sku', 'price', 'warehouse_id', 'initial_quantity']
    if not all(field in data for field in required_fields):
        return {"error": "Missing required fields"}, 400
        
    try:
        # Check if SKU already exists
        existing_product = Product.query.filter_by(sku=data['sku']).first()
        if existing_product:
            return {"error": "SKU already exists"}, 409

        # Create new product (Removed warehouse_id from Product model)
        product = Product(
            name=data['name'],
            sku=data['sku'],
            price=float(data['price']) # Assuming basic decimal check
            # warehouse_id removed to support multiple warehouses
        )
        db.session.add(product)
        
        # Flush to get the product ID without committing the transaction
        db.session.flush()
        
        # Update inventory count
        inventory = Inventory(
            product_id=product.id,
            warehouse_id=data['warehouse_id'],
            quantity=data['initial_quantity']
        )
        db.session.add(inventory)
        
        # 2. Single Atomic Commit
        db.session.commit()
        
        return {"message": "Product created", "product_id": product.id}, 201

    except Exception as e:
        # Rollback all changes if anything fails
        db.session.rollback()
        # In production, log the error conceptually here
        return {"error": "An internal error occurred while creating the product"}, 500
```

## Part 2: Database Design

Please see the attached `database_schema.sql` for the Schema and Constraints.

### Missing Requirements / Questions Discovered
1. **Suppliers & Products**: Can a single product have multiple suppliers? (Assuming 1-to-N for now: one supplier provides many products, but a single product comes from one active supplier).
2. **Bundles**: For bundles, is stock tracked at the parent bundle level, or strictly at the component level? If someone buys a bundle, do we deduct stock from individual component SKUs? (Assuming component level deduction).
3. **Threshold Definition**: Is a low-stock threshold set per-product globally, or per-warehouse per-product? (Assuming per-product globally for simplicity, though per-warehouse is more realistic).

### Decisions & Justification
- **`inventory_transactions` Table**: Included to satisfy "Track when inventory levels change". This serves as an append-only audit log.
- **`bundle_components` Join Table**: Satisfies "Some products might be bundles" by allowing a product to be composed of multiple other products.
- **Removed `warehouse_id` from `products`**: Fixed the issue where a product was tightly coupled to a single warehouse. The link is strictly maintained via the `inventory` table.

## Part 3: API Implementation

Please see the attached `api_implementation.js` for the Express.js implementation.

### Assumptions:
1. Since the backend stack for the user is primarily MERN (Node.js/Express), I've implemented the API using Express.
2. I assumed a SQL database accessed via a hypothetical query builder (like Knex.js) or raw SQL since the DB design requested SQL.
3. "Recent sales activity" was defined as having a transaction within the last 30 days.

