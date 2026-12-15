resource "aws_ecr_repository" "frontend" {
  name                 = "${var.project_prefix}-frontend"
  image_tag_mutability = "MUTABLE"
  force_delete         = true

  image_scanning_configuration {
    scan_on_push = false
  }

  tags = {
    Name = "${var.project_prefix}-frontend"
  }
}

resource "aws_ecr_repository" "backend" {
  name                 = "${var.project_prefix}-backend"
  image_tag_mutability = "MUTABLE"
  force_delete         = true

  image_scanning_configuration {
    scan_on_push = false
  }

  tags = {
    Name = "${var.project_prefix}-backend"
  }
}
