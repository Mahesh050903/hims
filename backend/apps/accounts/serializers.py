from django.contrib.auth import authenticate
from rest_framework import serializers
from apps.accounts.models import AuditLog, User


class UserSerializer(serializers.ModelSerializer):
    """Safe user representation without exposing password hashes."""

    doctor_id = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "full_name",
            "role",
            "phone",
            "is_active",
            "doctor_id",
            "created_at",
        ]
        read_only_fields = ["id", "created_at", "doctor_id"]

    def get_doctor_id(self, obj):
        doctor = getattr(obj, "doctor_profile", None)
        return doctor.id if doctor else None


class UserCreateUpdateSerializer(serializers.ModelSerializer):
    """Serializer for Admin creating or updating system users."""

    password = serializers.CharField(write_only=True, required=False, min_length=8)

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "full_name",
            "role",
            "phone",
            "is_active",
            "password",
        ]
        read_only_fields = ["id"]

    def create(self, validated_data):
        password = validated_data.pop("password", None)
        if not password:
            raise serializers.ValidationError({"password": "Password is required when creating a user."})
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        return user

    def update(self, instance, validated_data):
        password = validated_data.pop("password", None)
        for attr, val in validated_data.items():
            setattr(instance, attr, val)
        if password:
            instance.set_password(password)
        instance.save()
        return instance


class LoginSerializer(serializers.Serializer):
    """Validate username/email and password for JWT login."""

    username = serializers.CharField()
    password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        username_or_email = attrs.get("username", "").strip()
        password = attrs.get("password", "")

        user = authenticate(username=username_or_email, password=password)
        if not user and "@" in username_or_email:
            matched = User.objects.filter(email__iexact=username_or_email).first()
            if matched:
                user = authenticate(username=matched.username, password=password)

        if not user:
            raise serializers.ValidationError("Invalid username or password.")
        if not user.is_active:
            raise serializers.ValidationError("This account has been deactivated.")

        attrs["user"] = user
        return attrs


class LogoutSerializer(serializers.Serializer):
    refresh = serializers.CharField()


class RegisterSerializer(serializers.ModelSerializer):
    """Self-registration serializer assigning a safe non-privileged RECEPTION role."""

    password = serializers.CharField(write_only=True, min_length=8)
    email = serializers.EmailField(required=True)
    full_name = serializers.CharField(required=True, min_length=2, max_length=150)

    class Meta:
        model = User
        fields = ["username", "email", "full_name", "phone", "password"]

    def validate_username(self, value):
        cleaned = value.strip()
        if User.objects.filter(username__iexact=cleaned).exists():
            raise serializers.ValidationError("This username is already taken.")
        return cleaned

    def validate_email(self, value):
        cleaned = value.strip().lower()
        if User.objects.filter(email__iexact=cleaned).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return cleaned

    def create(self, validated_data):
        password = validated_data.pop("password")
        user = User(
            **validated_data,
            role=User.Role.RECEPTION,
            is_active=True,
        )
        user.set_password(password)
        user.save()
        return user


class GoogleAuthSerializer(serializers.Serializer):
    """Accept Google Identity Services ID token credential."""

    credential = serializers.CharField(write_only=True)


class AuditLogSerializer(serializers.ModelSerializer):
    user_name = serializers.CharField(source="user.full_name", read_only=True, default="System")
    user_role = serializers.CharField(source="user.role", read_only=True, default="")

    class Meta:
        model = AuditLog
        fields = [
            "id",
            "user",
            "user_name",
            "user_role",
            "action",
            "entity_type",
            "entity_id",
            "description",
            "metadata",
            "ip_address",
            "created_at",
        ]
