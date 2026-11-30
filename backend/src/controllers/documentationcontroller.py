import os
import re
import unicodedata
import uuid
from datetime import datetime, timedelta, timezone
from functools import wraps

from app import app, db
from decorators import verify_token
from flask import jsonify, request
from sqlalchemy.exc import IntegrityError

from src.models.documentationmodel import (
    DocumentationArticleModel as Article,
    DocumentationSectionModel as Section,
)
from src.models.usersessionsmodel import UserSessionModel as UserSession
from src.models.usuariomodel import UsuarioModel as User

TZ = timezone(timedelta(hours=-4))
SUPERUSER_ROLE_ID = 10
MAX_MARKDOWN_LENGTH = 200_000
MAX_ARTICLE_REQUEST_SIZE = MAX_MARKDOWN_LENGTH + 16 * 1024
MAX_IMAGE_SIZE = 5 * 1024 * 1024


def documentation_access_required(superuser=False):
    def decorator(handler):
        @wraps(handler)
        def decorated(*args, **kwargs):
            authorization = request.headers.get('Authorization', '')
            parts = authorization.split()
            if len(parts) != 2 or parts[0] != 'JWT':
                return jsonify({'error': 'Token de sesión requerido'}), 401

            claims = verify_token(parts[1])
            if not isinstance(claims, dict) or 'error' in claims:
                return jsonify({'error': 'La sesión expiró o no es válida'}), 401

            user_id = claims.get('id')
            jti = claims.get('jti')
            if not user_id or not jti:
                return jsonify({'error': 'La sesión expiró o no es válida'}), 401

            session = UserSession.query.filter_by(user_id=user_id, jti=jti).first()
            now = datetime.now(TZ)
            if (
                session is None
                or session.revoked_at is not None
                or session.expires_at.timestamp() <= now.timestamp()
            ):
                return jsonify({'error': 'La sesión expiró o no es válida'}), 401

            user = db.session.get(User, user_id)
            if user is None or not user.activado:
                return jsonify({'error': 'La cuenta no está activa'}), 401

            if superuser and user.id_rol != SUPERUSER_ROLE_ID:
                return jsonify({'error': 'Se requiere el rol Super Usuario'}), 403

            request.current_user = claims
            return handler(*args, **kwargs)

        return decorated

    return decorator


def _slugify(value):
    normalized = unicodedata.normalize('NFKD', value)
    ascii_value = normalized.encode('ascii', 'ignore').decode('ascii').lower()
    return re.sub(r'-+', '-', re.sub(r'[^a-z0-9]+', '-', ascii_value)).strip('-')


def _payload():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return None
    return data


def _order_value(value, default=0):
    if value is None:
        return default
    if isinstance(value, bool):
        return None
    try:
        order = int(value)
    except (TypeError, ValueError):
        return None
    return order if -100_000 <= order <= 100_000 else None


def _section_data(section, articles=None):
    if articles is None:
        articles = (
            Article.query.filter_by(section_id=section.id)
            .order_by(Article.sort_order.asc(), Article.id.asc())
            .all()
        )
    return {
        'id': section.id,
        'name': section.name,
        'slug': section.slug,
        'sort_order': section.sort_order,
        'created_at': section.created_at.isoformat(),
        'updated_at': section.updated_at.isoformat(),
        'articles': [_article_data(article) for article in articles],
    }


def _article_data(article):
    return {
        'id': article.id,
        'section_id': article.section_id,
        'title': article.title,
        'slug': article.slug,
        'content': article.content,
        'sort_order': article.sort_order,
        'created_at': article.created_at.isoformat(),
        'updated_at': article.updated_at.isoformat(),
    }


@app.get('/api/documentation')
@documentation_access_required()
def get_documentation():
    sections = Section.query.order_by(Section.sort_order.asc(), Section.id.asc()).all()
    articles_by_section = {section.id: [] for section in sections}
    if articles_by_section:
        articles = (
            Article.query.filter(Article.section_id.in_(articles_by_section))
            .order_by(Article.section_id.asc(), Article.sort_order.asc(), Article.id.asc())
            .all()
        )
        for article in articles:
            articles_by_section[article.section_id].append(article)

    return jsonify(
        {
            'sections': [
                _section_data(section, articles_by_section[section.id]) for section in sections
            ]
        }
    ), 200


@app.post('/api/documentation/sections')
@documentation_access_required(superuser=True)
def create_documentation_section():
    data = _payload()
    if data is None:
        return jsonify({'error': 'Se esperaba un objeto JSON'}), 400

    name = data.get('name', '').strip() if isinstance(data.get('name'), str) else ''
    slug_source = data.get('slug') or name
    slug = _slugify(slug_source) if isinstance(slug_source, str) else ''
    sort_order = _order_value(data.get('sort_order'))
    if not name or len(name) > 120 or not slug or len(slug) > 140 or sort_order is None:
        return jsonify({'error': 'Nombre, slug u orden de sección no válido'}), 400

    section = Section(name=name, slug=slug, sort_order=sort_order)
    db.session.add(section)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return jsonify({'error': 'Ya existe una sección con ese slug'}), 409

    return jsonify(_section_data(section)), 201


@app.put('/api/documentation/sections/<int:section_id>')
@documentation_access_required(superuser=True)
def update_documentation_section(section_id):
    section = db.session.get(Section, section_id)
    if section is None:
        return jsonify({'error': 'Sección no encontrada'}), 404

    data = _payload()
    if data is None:
        return jsonify({'error': 'Se esperaba un objeto JSON'}), 400

    name = section.name
    slug = section.slug
    sort_order = section.sort_order
    if 'name' in data:
        name = data['name'].strip() if isinstance(data['name'], str) else ''
        if not name or len(name) > 120:
            return jsonify({'error': 'El nombre de la sección no es válido'}), 400

    if 'slug' in data:
        slug = _slugify(data['slug']) if isinstance(data['slug'], str) else ''
        if not slug or len(slug) > 140:
            return jsonify({'error': 'El slug de la sección no es válido'}), 400

    if 'sort_order' in data:
        sort_order = _order_value(data['sort_order'])
        if sort_order is None:
            return jsonify({'error': 'El orden de la sección no es válido'}), 400

    section.name = name
    section.slug = slug
    section.sort_order = sort_order
    section.updated_at = datetime.now(TZ)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return jsonify({'error': 'Ya existe una sección con ese slug'}), 409

    return jsonify(_section_data(section)), 200


@app.delete('/api/documentation/sections/<int:section_id>')
@documentation_access_required(superuser=True)
def delete_documentation_section(section_id):
    section = db.session.get(Section, section_id)
    if section is None:
        return jsonify({'error': 'Sección no encontrada'}), 404

    db.session.delete(section)
    db.session.commit()
    return jsonify({'message': 'Sección eliminada'}), 200


@app.post('/api/documentation/articles')
@documentation_access_required(superuser=True)
def create_documentation_article():
    if request.content_length and request.content_length > MAX_ARTICLE_REQUEST_SIZE:
        return jsonify({'error': 'El contenido supera el límite permitido'}), 413

    data = _payload()
    if data is None:
        return jsonify({'error': 'Se esperaba un objeto JSON'}), 400

    title = data.get('title', '').strip() if isinstance(data.get('title'), str) else ''
    content = data.get('content', '') if isinstance(data.get('content'), str) else None
    slug_source = data.get('slug') or title
    slug = _slugify(slug_source) if isinstance(slug_source, str) else ''
    section_id = data.get('section_id')
    sort_order = _order_value(data.get('sort_order'))
    if (
        not title
        or len(title) > 180
        or content is None
        or len(content) > MAX_MARKDOWN_LENGTH
        or not slug
        or len(slug) > 180
        or isinstance(section_id, bool)
        or not isinstance(section_id, int)
        or sort_order is None
    ):
        return jsonify({'error': 'Los datos del artículo no son válidos'}), 400

    if db.session.get(Section, section_id) is None:
        return jsonify({'error': 'La sección seleccionada no existe'}), 400

    article = Article(
        section_id=section_id,
        title=title,
        slug=slug,
        content=content,
        sort_order=sort_order,
    )
    db.session.add(article)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return jsonify({'error': 'Ya existe un artículo con ese slug'}), 409

    return jsonify(_article_data(article)), 201


@app.put('/api/documentation/articles/<int:article_id>')
@documentation_access_required(superuser=True)
def update_documentation_article(article_id):
    if request.content_length and request.content_length > MAX_ARTICLE_REQUEST_SIZE:
        return jsonify({'error': 'El contenido supera el límite permitido'}), 413

    article = db.session.get(Article, article_id)
    if article is None:
        return jsonify({'error': 'Artículo no encontrado'}), 404

    data = _payload()
    if data is None:
        return jsonify({'error': 'Se esperaba un objeto JSON'}), 400

    title = article.title
    slug = article.slug
    content = article.content
    section_id = article.section_id
    sort_order = article.sort_order
    if 'title' in data:
        title = data['title'].strip() if isinstance(data['title'], str) else ''
        if not title or len(title) > 180:
            return jsonify({'error': 'El título del artículo no es válido'}), 400

    if 'slug' in data:
        slug = _slugify(data['slug']) if isinstance(data['slug'], str) else ''
        if not slug or len(slug) > 180:
            return jsonify({'error': 'El slug del artículo no es válido'}), 400

    if 'content' in data:
        content = data['content']
        if not isinstance(content, str) or len(content) > MAX_MARKDOWN_LENGTH:
            return jsonify({'error': 'El contenido del artículo no es válido'}), 400

    if 'section_id' in data:
        section_id = data['section_id']
        if (
            isinstance(section_id, bool)
            or not isinstance(section_id, int)
            or db.session.get(Section, section_id) is None
        ):
            return jsonify({'error': 'La sección seleccionada no existe'}), 400

    if 'sort_order' in data:
        sort_order = _order_value(data['sort_order'])
        if sort_order is None:
            return jsonify({'error': 'El orden del artículo no es válido'}), 400

    article.title = title
    article.slug = slug
    article.content = content
    article.section_id = section_id
    article.sort_order = sort_order
    article.updated_at = datetime.now(TZ)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return jsonify({'error': 'Ya existe un artículo con ese slug'}), 409

    return jsonify(_article_data(article)), 200


@app.delete('/api/documentation/articles/<int:article_id>')
@documentation_access_required(superuser=True)
def delete_documentation_article(article_id):
    article = db.session.get(Article, article_id)
    if article is None:
        return jsonify({'error': 'Artículo no encontrado'}), 404

    db.session.delete(article)
    db.session.commit()
    return jsonify({'message': 'Artículo eliminado'}), 200


def _image_extension(data):
    if data.startswith(b'\x89PNG\r\n\x1a\n'):
        return '.png'
    if data.startswith(b'\xff\xd8\xff'):
        return '.jpg'
    if len(data) >= 12 and data[:4] == b'RIFF' and data[8:12] == b'WEBP':
        return '.webp'
    return None


@app.post('/api/documentation/images')
@documentation_access_required(superuser=True)
def upload_documentation_image():
    if request.content_length and request.content_length > MAX_IMAGE_SIZE + 64 * 1024:
        return jsonify({'error': 'La imagen supera el límite de 5 MB'}), 413

    uploaded_file = request.files.get('file')
    if uploaded_file is None:
        return jsonify({'error': 'Selecciona una imagen para cargar'}), 400

    image_data = uploaded_file.stream.read(MAX_IMAGE_SIZE + 1)
    if not image_data:
        return jsonify({'error': 'El archivo está vacío'}), 400
    if len(image_data) > MAX_IMAGE_SIZE:
        return jsonify({'error': 'La imagen supera el límite de 5 MB'}), 413

    extension = _image_extension(image_data)
    if extension is None:
        return jsonify({'error': 'Formato no permitido. Usa PNG, JPG o WebP'}), 415

    filename = f'{uuid.uuid4().hex}{extension}'
    upload_directory = os.path.join(app.static_folder, 'uploads', 'documentation')
    try:
        os.makedirs(upload_directory, exist_ok=True)
        with open(os.path.join(upload_directory, filename), 'wb') as image_file:
            image_file.write(image_data)
    except OSError:
        app.logger.exception('No se pudo guardar una imagen de documentación')
        return jsonify({'error': 'No se pudo guardar la imagen'}), 500

    return jsonify({'path': f'/static/uploads/documentation/{filename}'}), 201
