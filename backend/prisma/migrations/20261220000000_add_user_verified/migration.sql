-- AlterTable
-- Tài khoản mới đăng ký phải xác minh mã trước khi đăng nhập; tài khoản đã có coi như đã xác minh.
ALTER TABLE "users" ADD COLUMN "verified" BOOLEAN NOT NULL DEFAULT true;
