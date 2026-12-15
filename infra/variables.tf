variable "aws_region" {
  description = "Region AWS default untuk seluruh resource JalanHalus"
  type        = string
  default     = "us-east-1"
}

variable "project_prefix" {
  description = "Prefix penamaan resource AWS"
  type        = string
  default     = "jalanhalus"
}

variable "student_name" {
  description = "Nama panggilan peserta huruf kecil tanpa spasi untuk penamaan bucket unik"
  type        = string

  validation {
    condition     = can(regex("^[a-z0-9-]+$", var.student_name))
    error_message = "student_name hanya boleh berisi huruf kecil, angka, dan tanda hubung."
  }
}

variable "db_password" {
  description = "Password master untuk database RDS PostgreSQL"
  type        = string
  sensitive   = true

  validation {
    condition     = length(var.db_password) >= 8
    error_message = "db_password minimal terdiri dari 8 karakter."
  }
}

variable "frontend_image_tag" {
  description = "Tag image Docker untuk container Frontend di ECR"
  type        = string
  default     = "latest"
}

variable "backend_image_tag" {
  description = "Tag image Docker untuk container Backend di ECR"
  type        = string
  default     = "latest"
}
