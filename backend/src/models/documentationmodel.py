from datetime import datetime, timedelta, timezone
from typing import ClassVar

from app import db

TZ = timezone(timedelta(hours=-4))


class DocumentationSectionModel(db.Model):
    __tablename__ = 'documentation_section'
    __table_args__: ClassVar[dict[str, str]] = {'schema': 'master'}

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    slug = db.Column(db.String(140), nullable=False, unique=True)
    sort_order = db.Column(db.Integer, nullable=False, default=0)
    created_at = db.Column(db.DateTime, nullable=False, default=lambda: datetime.now(TZ))
    updated_at = db.Column(
        db.DateTime,
        nullable=False,
        default=lambda: datetime.now(TZ),
        onupdate=lambda: datetime.now(TZ),
    )


class DocumentationArticleModel(db.Model):
    __tablename__ = 'documentation_article'
    __table_args__: ClassVar[dict[str, str]] = {'schema': 'master'}

    id = db.Column(db.Integer, primary_key=True)
    section_id = db.Column(
        db.Integer,
        db.ForeignKey('master.documentation_section.id', ondelete='CASCADE'),
        nullable=False,
    )
    title = db.Column(db.String(180), nullable=False)
    slug = db.Column(db.String(180), nullable=False, unique=True)
    content = db.Column(db.Text, nullable=False, default='')
    sort_order = db.Column(db.Integer, nullable=False, default=0)
    created_at = db.Column(db.DateTime, nullable=False, default=lambda: datetime.now(TZ))
    updated_at = db.Column(
        db.DateTime,
        nullable=False,
        default=lambda: datetime.now(TZ),
        onupdate=lambda: datetime.now(TZ),
    )
