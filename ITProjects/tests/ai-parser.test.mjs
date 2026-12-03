import test from 'node:test';
import assert from 'node:assert/strict';
import { parseClientMessage } from '../lib/ai-parser.mjs';

test('извлекает обхват груди из сокращения «ОГ» и слова «грудь»', () => {
  assert.equal(parseClientMessage('Нужен пиджак, ОГ 102, талия 88').chest, 102);
  assert.equal(parseClientMessage('Пошив пальто, грудь 92').chest, 92);
  assert.equal(parseClientMessage('Камзол, кеуде 96').chest, 96);
});

test('извлекает длину рукава (ДР / рукав)', () => {
  assert.equal(parseClientMessage('Рубашка, ДР 65, грудь 104').sleeveLength, 65);
  assert.equal(parseClientMessage('Пальто, рукав 62, обхват груди 92').sleeveLength, 62);
});

test('нормализует казахстанский номер телефона', () => {
  assert.equal(parseClientMessage('Мой номер +7 701 234 56 78, нужен костюм').phone, '+7 701 234 56 78');
  assert.equal(parseClientMessage('Звоните 8 777 123 45 67').phone, '+7 777 123 45 67');
});

test('извлекает имя из явных конструкций', () => {
  assert.equal(parseClientMessage('Здравствуйте, меня зовут Анна Смирнова, грудь 92').name, 'Анна Смирнова');
  assert.equal(parseClientMessage('Менің атым Аяулым, кеуде 90').name, 'Аяулым');
  assert.equal(parseClientMessage('Клиент: Марат Алиев, рукав 64').name, 'Марат Алиев');
});

test('распознаёт изделие, ткань, срок и срочность как доп. данные', () => {
  const result = parseClientMessage('Срочно нужно вечернее платье из бордового шелка, ОГ 90, к 20 декабря');
  assert.equal(result.garment, 'платье');
  assert.equal(result.fabric, 'шелк');
  assert.equal(result.deadline, '20 декабря');
  assert.equal(result.urgent, true);
});

test('не выдумывает мерки при их отсутствии (нет галлюцинаций)', () => {
  const result = parseClientMessage('Хочу тренч бежевый из габардина, мерки снимем в ателье');
  assert.equal(result.chest, null);
  assert.equal(result.sleeveLength, null);
  assert.deepEqual(result.missing, ['name', 'phone', 'chest', 'sleeveLength']);
});

test('считает уверенность как долю найденных полей профиля', () => {
  const result = parseClientMessage('Меня зовут Анна, +7 701 234 56 78, грудь 92, рукав 62');
  assert.equal(result.confidence, 1);
  assert.deepEqual(result.recognized.sort(), ['chest', 'name', 'phone', 'sleeveLength']);
  assert.deepEqual(result.missing, []);
});

test('возвращает пустой результат для пустого ввода', () => {
  const result = parseClientMessage('   ');
  assert.equal(result.confidence, 0);
  assert.equal(result.name, null);
  assert.deepEqual(result.recognized, []);
});
