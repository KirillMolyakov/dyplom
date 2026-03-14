// server/routes/helpers/shop.js
export const withShop = (sql) => `(${sql}) AND shop_id = $SHOP$`;
