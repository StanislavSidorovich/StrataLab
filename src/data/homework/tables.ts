import type { HomeTable } from './types'

/** The demo shop's tables as the panel next to a question shows them (the first three rows of each). */
export const DEMO_PANEL: Record<string, HomeTable> = {
  customers: {
    name: 'customers', rows: 200,
    cols: [{ name: 'customer_id', type: 'INTEGER', pk: true }, { name: 'full_name', type: 'VARCHAR' }, { name: 'city', type: 'VARCHAR' }, { name: 'signup_date', type: 'DATE' }, { name: 'channel', type: 'VARCHAR' }],
    sample: [[1, 'Ivan Ferreira', 'Madrid', '2024-11-03', 'ads'], [2, 'Maria Rodrigues', 'Coimbra', '2024-08-29', 'ads'], [3, 'Tiago Sousa', 'Porto', '2024-06-27', 'ads']],
  },
  products: {
    name: 'products', rows: 16,
    cols: [{ name: 'product_id', type: 'INTEGER', pk: true }, { name: 'product_name', type: 'VARCHAR' }, { name: 'category', type: 'VARCHAR' }, { name: 'price', type: 'DECIMAL(10,2)' }],
    sample: [[1, 'Espresso beans 1kg', 'Coffee', '18.50'], [2, 'Filter coffee 500g', 'Coffee', '9.90'], [3, 'Decaf 250g', 'Coffee', '7.20']],
  },
  orders: {
    name: 'orders', rows: 1500,
    cols: [{ name: 'order_id', type: 'INTEGER', pk: true }, { name: 'customer_id', type: 'INTEGER', fk: 'customers' }, { name: 'ordered_at', type: 'TIMESTAMP' }, { name: 'status', type: 'VARCHAR' }],
    sample: [[1, 37, '2024-10-16 23:50:09', 'delivered'], [2, 65, '2024-01-02 21:32:41', 'cancelled'], [3, 98, '2024-06-09 11:04:08', 'shipped']],
  },
  order_items: {
    name: 'order_items', rows: 3000,
    cols: [{ name: 'order_id', type: 'INTEGER', pk: true, fk: 'orders' }, { name: 'line_no', type: 'INTEGER', pk: true }, { name: 'product_id', type: 'INTEGER', fk: 'products' }, { name: 'quantity', type: 'INTEGER' }],
    sample: [[1, 1, 10, 1], [1, 2, 15, 2], [2, 1, 12, 2]],
  },
}
