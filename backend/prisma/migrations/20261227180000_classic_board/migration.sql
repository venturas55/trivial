-- Tablero clásico: el anillo pasa de 36 a 42 casillas (7 por tramo en lugar de 6).
-- Conserva el tramo y el pasillo de cada ficha en las partidas ya empezadas.
UPDATE `GamePlayer`
SET `boardPosition` = CASE
    WHEN `boardPosition` >= 36 THEN `boardPosition` + 6
    ELSE `boardPosition` + FLOOR(`boardPosition` / 6)
END;

-- Las partidas en sala de espera empiezan ya en la casilla central.
UPDATE `GamePlayer`
INNER JOIN `Game` ON `Game`.`id` = `GamePlayer`.`gameId`
SET `GamePlayer`.`boardPosition` = 42
WHERE `Game`.`status` = 'LOBBY';
