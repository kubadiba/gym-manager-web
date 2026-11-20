from fastapi import APIRouter, Depends

from app.api.providers import get_auth_service
from app.core.deps import get_current_user
from app.models import User
from app.schemas.auth import LoginIn, RegisterIn, TokenOut, UserOut
from app.services.auth_service import AuthService

router = APIRouter(prefix="/auth", tags=["Автентифікація"])


@router.post("/login", response_model=TokenOut)
def login(body: LoginIn, svc: AuthService = Depends(get_auth_service)):
    return svc.login(body.email, body.password)


@router.post("/register", response_model=TokenOut, status_code=201)
def register(body: RegisterIn, svc: AuthService = Depends(get_auth_service)):
    return svc.register(body)


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    return user
