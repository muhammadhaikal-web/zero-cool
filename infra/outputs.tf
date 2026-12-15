output "alb_dns_name" {
  description = "DNS publik Application Load Balancer"
  value       = aws_lb.main.dns_name
}

output "app_url" {
  description = "Alamat URL aplikasi JalanHalus"
  value       = "http://${aws_lb.main.dns_name}"
}

output "ecr_frontend_url" {
  description = "URL repository ECR Frontend"
  value       = aws_ecr_repository.frontend.repository_url
}

output "ecr_backend_url" {
  description = "URL repository ECR Backend"
  value       = aws_ecr_repository.backend.repository_url
}

output "rds_endpoint" {
  description = "Hostname endpoint Amazon RDS PostgreSQL"
  value       = aws_db_instance.main.address
}

output "s3_photos_bucket" {
  description = "Nama bucket S3 privat untuk foto bukti laporan"
  value       = local.photos_bucket_name
}

output "ecs_cluster_name" {
  description = "Nama Amazon ECS Cluster"
  value       = aws_ecs_cluster.main.name
}

output "ecs_frontend_service" {
  description = "Nama ECS Service Frontend"
  value       = aws_ecs_service.frontend.name
}

output "ecs_backend_service" {
  description = "Nama ECS Service Backend"
  value       = aws_ecs_service.backend.name
}
