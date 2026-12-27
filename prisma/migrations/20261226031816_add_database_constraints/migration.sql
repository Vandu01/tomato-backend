-- This is an empty migration.

-- Rider capacity must be positive
ALTER TABLE "Rider"
ADD CONSTRAINT "rider_capacity_positive"
CHECK ("capacity" > 0);

-- Order total cannot be negative
ALTER TABLE "Order"
ADD CONSTRAINT "order_total_non_negative"
CHECK ("total" >= 0);

-- Restaurant latitude must be valid
ALTER TABLE "Restaurant"
ADD CONSTRAINT "restaurant_latitude_valid"
CHECK ("latitude" >= -90 AND "latitude" <= 90);

-- Restaurant longitude must be valid
ALTER TABLE "Restaurant"
ADD CONSTRAINT "restaurant_longitude_valid"
CHECK ("longitude" >= -180 AND "longitude" <= 180);

-- Rider latitude must be valid when present
ALTER TABLE "Rider"
ADD CONSTRAINT "rider_latitude_valid"
CHECK ("latitude" IS NULL OR ("latitude" >= -90 AND "latitude" <= 90));

-- Rider longitude must be valid when present
ALTER TABLE "Rider"
ADD CONSTRAINT "rider_longitude_valid"
CHECK ("longitude" IS NULL OR ("longitude" >= -180 AND "longitude" <= 180));

-- Payment amount cannot be negative
ALTER TABLE "Payment"
ADD CONSTRAINT "payment_amount_non_negative"
CHECK ("amount" >= 0);

-- Offer expiration must be after creation
ALTER TABLE "DispatchOffer"
ADD CONSTRAINT "offer_expiry_valid"
CHECK ("expiresAt" > "createdAt");

-- Only one pending offer per order
CREATE UNIQUE INDEX "one_pending_offer_per_order"
ON "DispatchOffer" ("orderId")
WHERE "status" = 'PENDING';
